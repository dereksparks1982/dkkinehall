"""Trim a short mechanical transient from the owner-selected CC0 WAV."""
from pathlib import Path
import struct
import wave

SOURCE = "840297__eskildnp__flashlight-switch-onoff.wav"

def stage(source_root, docs):
    source = Path(source_root) / "assets/sound" / SOURCE
    if not source.is_file() or source.stat().st_size > 16*1024*1024:
        raise RuntimeError("Approved Maglite recording missing or oversized")
    with wave.open(str(source), "rb") as wav:
        channels, width, rate, frames = wav.getnchannels(), wav.getsampwidth(), wav.getframerate(), wav.getnframes()
        if channels not in (1,2) or width not in (2,3,4) or not 8000 <= rate <= 96000 or not 1 <= frames <= rate*60:
            raise RuntimeError("Unsupported button sound PCM format")
        data = wav.readframes(frames)
    stride = channels*width
    if len(data) != frames*stride:
        raise RuntimeError("Truncated button sound recording")
    samples = [int.from_bytes(data[i:i+width], "little", signed=True)
               for i in range(0,len(data),width)]
    # Select the strongest sample-to-sample transient on either channel.
    peak = max(range(channels,len(samples)), key=lambda i: abs(samples[i]-samples[i-channels])) if frames>1 else 0
    channel = peak % channels
    start = max(0,peak//channels-int(rate*.012))
    end = min(frames,start+int(rate*.16))
    values = samples[start*channels+channel:end*channels:channels]
    level = max(map(abs,values),default=0)
    gain = 18000/max(1,level)
    fade = max(1,int(rate*.008))
    output = bytearray()
    for i,value in enumerate(values):
        envelope=min(1,i/fade,(len(values)-1-i)/fade)
        output.extend(struct.pack("<h",round(value*gain*envelope)))
    target = Path(docs)/"assets/sound/button-click.wav"
    target.parent.mkdir(parents=True,exist_ok=True)
    with wave.open(str(target),"wb") as wav:
        wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(rate); wav.writeframes(output)
    print("Staged short Maglite button sound:",target)
