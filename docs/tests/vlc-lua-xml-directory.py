#!/usr/bin/env python3
"""Exercise the worker's actual Lua C API and local extension data backend."""
import runpy
import tempfile
from pathlib import Path

root=Path(__file__).resolve().parent.parent
mod=runpy.run_path(str(root/'kinehall-lua.py'))
Network=runpy.run_path(str(root/'kinehall-lua-network.py'))['Network']
n=Network()
def dispatch(op,*args):
    if op=='status':
        return 'idle'
    if op=='xml-escape':
        from xml.sax.saxutils import escape
        return escape(args[0])
    if op=='xml-unescape':
        from xml.sax.saxutils import unescape
        return unescape(args[0])
    if op=='test-integer':
        return args[0]
    return n.dispatch(op,*args)
lua=mod['Lua'](mod['runtime'](),dispatch)
try:
    lua.execute(mod['BOOT'],'bridge')
    lua.execute(r"""
local s=vlc.memory_stream('<root x="a &amp; b"><empty/><n>one &lt; two</n></root>')
local r=assert(vlc.xml():create_reader(s))
local k,v=r:read();assert(k==1 and v=='root' and r:node_empty()==0 and r:name()=='root')
local a,b=r:next_attr();assert(a=='x' and b=='a & b' and r:next_attr()==nil)
k,v=r:read();assert(k==1 and v=='empty' and r:node_empty()==1)
k,v=r:read();assert(k==1 and v=='n')
k,v=r:read();assert(k==3 and v=='one < two' and r:value()==v and r:node_empty()==-1)
k,v=r:read();assert(k==2 and v=='n')
k,v=r:read();assert(k==2 and v=='root')
assert(r:read()==0);r:close();s:close()
local bad=vlc.memory_stream('<!DOCTYPE r [<!ENTITY e "bad">]><r>&e;</r>')
local reader=assert(vlc.xml():create_reader(bad));assert(reader:read()==-1);reader:close();bad:close()
local broken=vlc.memory_stream('<r>')
reader=assert(vlc.xml():create_reader(broken));assert(reader:read()==-1);reader:close();broken:close()
local x,y=vlc.strings.convert_xml_special_chars('<','&');assert(x=='&lt;' and y=='&amp;')
x,y=vlc.strings.resolve_xml_special_chars(x,y);assert(x=='<' and y=='&')
local integer=9007199254740993;assert(__dk_rpc('test-integer',integer)==integer)
assert(math.type(__dk_rpc('test-integer',integer))=='integer')
assert(vlc.playlist.status()=='stopped')
""")
    with tempfile.TemporaryDirectory() as temp:
        folder=Path(temp)
        (folder/'a space.txt').write_bytes(b'abc\x00\xff')
        (folder/'skip.mp3').touch()
        (folder/'.hidden').touch()
        (folder/'sub').mkdir()
        import json
        lua.execute('local root='+json.dumps(temp)+r"""
local d=assert(vlc.directory_stream(root))
local rows=d:readdir('mp3',false)
assert(#rows==2 and rows[1]:name()=='sub' and rows[1]:type()=='directory')
assert(rows[2]:name()=='a space.txt' and rows[2]:uri():find('a%20space.txt',1,true))
local p=assert(vlc.strings.make_path(rows[2]:uri()))
local f=assert(vlc.io.open(p,'rb'));assert(f:read('*a')=='abc'..string.char(0,255));f:close()
assert(#d:readdir('',true)==4);d:close()
""")
finally:
    lua.shutdown()
    n.shutdown()
assert not n.handles
print('PASS: Lua XML, directory and integer fixtures')
