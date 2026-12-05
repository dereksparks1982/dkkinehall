#!/usr/bin/env python3
"""Run a trusted VLC Lua extension in its own Lua process."""
import ctypes as C
import ctypes.util
import json
import os
from pathlib import Path
import sys
import runpy
import base64
import mimetypes
import tempfile
import urllib.parse
import urllib.request

P = C.c_void_p
I = C.c_int
S = C.c_char_p
Z = C.c_size_t

BOOT = r'''
local function rpc(op, ...)
  local value, err = __dk_rpc(op, ...)
  if err then error(err, 2) end
  return value
end
local function status(k) return rpc('status', k) end
local function command(k, v) return rpc('command', k, v) end
vlc = {
  playlist = {
    play=function() return command('play') end,
    pause=function() return command('toggle') end,
    stop=function() return command('stop') end,
    next=function() return command('next') end,
    prev=function() return command('previous') end,
    status=function() local s=status('state'); if s=='playing' or s=='paused' then return s end; if s=='idle' or s=='stopped' then return 'stopped' end; return 'unknown' end,
  },
  volume = {
    get=function() return math.floor((status('volume') or 0)*256/100+0.5) end,
    set=function(v) if type(v)~='number' or v~=v or v==math.huge or v==-math.huge then error('Invalid volume') end; return command('volume',math.floor(math.max(0,math.min(512,v))*100/256+0.5)) end,
  },
  msg = {}, input = {}, object = {}, var = {}, misc = {},
}
-- VLC uses 32 units per step; the player supports 0–200% (0–512 units).
function vlc.volume.up(n) return vlc.volume.set(math.max(0,math.min(512,vlc.volume.get()+(n or 1)*32))) end
function vlc.volume.down(n) return vlc.volume.up(-(n or 1)) end
for _,level in ipairs({'dbg','info','warn','err'}) do
  vlc.msg[level]=function(...) local a={...}; for i,v in ipairs(a) do a[i]=tostring(v) end; rpc('message',level,table.concat(a,' ')) end
end
function vlc.object.input() if status('state')~='idle' then return {} end end
function vlc.input.is_playing() return status('state')=='playing' end
function vlc.input.item()
  local name=status('title'); if not name then return nil end
  return {name=function() return name end, duration=function() return (status('duration') or 0)*1000000 end,
    metas=function() return {title=name} end}
end
function vlc.var.get(_, name)
  if name=='time' then return (status('position') or 0)*1000000 end
  if name=='length' then return (status('duration') or 0)*1000000 end
  if name=='position' then local d=status('duration') or 0; return d>0 and (status('position') or 0)/d or 0 end
  if name=='state' then return status('state') end
  if name=='rate' then return status('rate') or 1 end
  error('VLC variable not implemented: '..tostring(name))
end
function vlc.var.set(_, name, value)
  if name=='time' then return command('seek',value/1000000) end
  if name=='position' then return command('seek-fraction',value) end
  if name=='rate' then return command('rate',value) end
  error('VLC variable not implemented: '..tostring(name))
end
-- Modern VLC player subset, with the documented microsecond time units.
vlc.player={}
function vlc.player.is_playing() return status('state')=='playing' or status('state')=='paused' end
function vlc.player.get_time() return (status('position') or 0)*1000000 end
function vlc.player.get_position() local d=status('duration') or 0;return d>0 and math.max(0,math.min(1,(status('position') or 0)/d)) or 0 end
function vlc.player.get_rate() return status('rate') or 1 end
function vlc.player.set_rate(f) return command('rate',f) end
local supported_rates={.25,.5,.75,.9,1,1.1,1.25,1.5,1.75,2,2.5,3}
function vlc.player.increment_rate() local r=vlc.player.get_rate();for _,v in ipairs(supported_rates) do if v>r+.0001 then return vlc.player.set_rate(v) end end end
function vlc.player.decrement_rate() local r=vlc.player.get_rate();for i=#supported_rates,1,-1 do if supported_rates[i]<r-.0001 then return vlc.player.set_rate(supported_rates[i]) end end end
function vlc.player.seek_by_time_absolute(us) return command('seek',us/1000000) end
function vlc.player.seek_by_time_relative(us) return command('seek-relative',us/1000000) end
function vlc.player.seek_by_pos_absolute(f) return command('seek-fraction',f) end
function vlc.player.seek_by_pos_relative(f) return command('seek-relative-fraction',f) end
function vlc.player.item()
  local name=status('title');if not name then return nil end
  return {name=function() return name end,duration=function() return status('duration') or -1 end,metas=function() return {title=name} end}
end
function vlc.misc.mdate() return rpc('clock') end
function vlc.misc.mwait(t) return rpc('wait',t) end
vlc.version=function() return 'DK Kinehall VLC API bridge 1' end
function vlc.deactivate() return rpc('deactivate-request') end
-- This worker has no fixed callback watchdog; explicit stop still terminates it.
function vlc.keep_alive() return true end
-- Network data stays in the Lua worker, including non-UTF-8 bytes.
local function native(op,...)
  return __dk_rpc(op,...)
end
local function ncall(op,...)
  local value,err=native(op,...)
  if err then error(err,2) end
  return value
end
vlc.config={}
for _,name in ipairs({'datadir','userdatadir','homedir','configdir','cachedir'}) do
  vlc.config[name]=function() return ncall('config-path',name) end
end
function vlc.config.datadir_list(name)
  name=tostring(name or '')
  return {ncall('config-path','userdatadir',name),ncall('config-path','datadir',name)}
end
vlc.io={open=io.open}
function vlc.io.readdir(path)
  local count=ncall('fs-dir-count',path)
  local rows={}
  for i=1,count do rows[i]=ncall('fs-dir-entry',i) end
  return rows
end
function vlc.io.stat(path)
  local kind,err=native('fs-stat',path,'type')
  if not kind then return nil,err end
  local result={type=kind}
  for _,field in ipairs({'size','mode','uid','gid','atime','mtime','ctime','ino','dev','nlink'}) do result[field]=ncall('fs-stat',path,field) end
  return result
end
function vlc.io.mkdir(path,mode) return native('fs-mkdir',path,mode) end
function vlc.io.unlink(path) return native('fs-unlink',path) end
function vlc.io.rename(old,new) return native('fs-rename',old,new) end
vlc.net={}
for key,value in pairs({POLLIN=1,POLLPRI=2,POLLOUT=4,POLLERR=8,POLLHUP=16,POLLNVAL=32,POLLRDHUP=8192}) do vlc.net[key]=value end
function vlc.net.connect_tcp(host,port) return native('net-connect',host,port) end
function vlc.net.close(fd) return ncall('net-close',fd) end
function vlc.net.send(fd,data,len) return native('net-send',fd,data,len) end
function vlc.net.recv(fd,len) return native('net-recv',fd,len) end
vlc.net.read=vlc.net.recv
vlc.net.write=vlc.net.send
function vlc.net.poll(fds)
  local args={}
  for fd,events in pairs(fds) do args[#args+1]=fd;args[#args+1]=events end
  local count=ncall('net-poll',table.unpack(args))
  for fd in pairs(fds) do fds[fd]=ncall('net-revents',fd) end
  return count
end
function vlc.net.listen_tcp(host,port)
  local fd,err=native('net-listen',host,port)
  if not fd then return nil,err end
  local listener={}
  function listener:accept() return ncall('net-accept',fd) end
  function listener:fds() return {fd} end
  function listener:close() if fd then ncall('net-close',fd);fd=nil end end
  return setmetatable(listener,{__gc=listener.close})
end
local stream_ids=setmetatable({},{__mode='k'})
local function stream_object(id,err)
  if not id then return nil,err end
  local stream={}
  stream_ids[stream]=id
  function stream:read(n) return ncall('stream-read',id,n) end
  function stream:readline() return ncall('stream-line',id) end
  function stream:getsize() return ncall('stream-size',id) end
  function stream:seek(offset) return native('stream-seek',id,offset) end
  function stream:close() if id then ncall('stream-close',id);id=nil;stream_ids[self]=nil end end
  return setmetatable(stream,{__gc=stream.close})
end
function vlc.stream(uri) return stream_object(native('stream-open',uri)) end
function vlc.memory_stream(data) return stream_object(native('stream-memory',data)) end
function vlc.directory_stream(path)
  local id,err=native('directory-open',path)
  if not id then return nil,err end
  local directory={}
  function directory:readdir(filter,hidden)
    local rows={}
    local count=ncall('directory-refresh',id,filter or '',not not hidden)
    for i=1,count do
      local name=ncall('directory-field',id,i,'name')
      local uri=ncall('directory-field',id,i,'uri')
      local kind=ncall('directory-field',id,i,'type')
      rows[i]={name=function() return name end,uri=function() return uri end,
        type=function() return kind end,duration=function() return 0 end,
        metas=function() return {title=name} end}
    end
    return rows
  end
  function directory:close() if id then ncall('stream-close',id);id=nil end end
  return setmetatable(directory,{__gc=directory.close})
end
function vlc.xml()
  local xml={}
  function xml:create_reader(stream)
    local sid=stream_ids[stream]
    if not sid then return nil,'Expected an open byte stream' end
    local id,err=native('xml-open',sid)
    if not id then return nil,err end
    local reader={}
    function reader:read()
      local kind=ncall('xml-read',id)
      if kind<=0 then return kind end
      return kind,ncall('xml-value',id)
    end
    function reader:next_attr()
      local name=ncall('xml-attr',id)
      if name~=nil then return name,ncall('xml-attr-value',id) end
    end
    function reader:name() local kind=ncall('xml-kind',id);if kind==1 or kind==2 then return ncall('xml-value',id) end end
    function reader:value() return ncall('xml-value',id) end
    function reader:node_empty() return ncall('xml-empty',id) end
    function reader:close() if id then ncall('xml-close',id);id=nil end end
    return setmetatable(reader,{__gc=reader.close})
  end
  return xml
end
vlc.strings={}
local function string_list(op,...)
  local a=table.pack(...)
  for i=1,a.n do a[i]=ncall(op,a[i]) end
  return table.unpack(a,1,a.n)
end
function vlc.strings.resolve_xml_special_chars(...) return string_list('xml-unescape',...) end
function vlc.strings.convert_xml_special_chars(...) return string_list('xml-escape',...) end
function vlc.strings.make_path(uri) return native('url-path',uri) end
function vlc.strings.from_charset(charset,value) local result=native('charset-decode',charset,value);return result or '' end
vlc.rand={number=function() return ncall('rand-number') end,bytes=function(size) return ncall('rand-bytes',size) end}
function vlc.strings.decode_uri(...)
  local a={...};for i,v in ipairs(a) do a[i]=ncall('url-decode',v) end;return table.unpack(a)
end
function vlc.strings.encode_uri_component(...)
  local a={...};for i,v in ipairs(a) do a[i]=ncall('url-encode',v) end;return table.unpack(a)
end
function vlc.strings.make_uri(path,scheme) return ncall('url-make',path,scheme) end
function vlc.strings.url_parse(url)
  local t={}
  for _,key in ipairs({'protocol','username','password','host','port','path','option'}) do t[key]=ncall('url-field',url,key) end
  return t
end
vlc.net.url_parse=vlc.strings.url_parse

-- Native dialog objects are mirrored in the Kinehall renderer.
local dialog_callbacks, dialog_owners = {}, {}
local function widget(dialog, kind, value, callback, col, row, colspan, rowspan, width, height)
  local id=rpc('dialog-add',dialog,kind,value,col,row,colspan,rowspan,width,height)
  dialog_owners[id]=dialog
  if callback then dialog_callbacks[id]=callback end
  local w={}
  function w:set_text(text)
    if kind=='image' then
      local source=tostring(text)
      local uri=ncall('widget-image-uri',source)
      rpc('widget-set',dialog,id,'image',uri)
      return rpc('widget-set',dialog,id,'text',source)
    end
    return rpc('widget-set',dialog,id,'text',tostring(text))
  end
  function w:set_image(path) return w:set_text(path) end
  function w:animate() return rpc('widget-animate',dialog,id) end
  function w:stop() return rpc('widget-stop',dialog,id) end
  function w:get_text() return rpc('widget-get',dialog,id,'text') or '' end
  function w:set_checked(v) return rpc('widget-set',dialog,id,'checked',not not v) end
  function w:get_checked() return not not rpc('widget-get',dialog,id,'checked') end
  function w:add_value(text,n) return rpc('widget-option',dialog,id,tostring(text),n) end
  function w:clear() return rpc('widget-clear',dialog,id) end
  function w:get_value() return rpc('widget-get',dialog,id,'value') end
  function w:set_value(v) return rpc('widget-set',dialog,id,'value',v) end
  function w:get_selection()
    local result={}
    local count=rpc('widget-selection-count',dialog,id) or 0
    for i=1,count do
      local key=rpc('widget-selection-key',dialog,id,i)
      if key~=nil then result[key]=rpc('widget-selection-label',dialog,id,i) end
    end
    return result
  end
  function w:set_visible(v) return rpc('widget-set',dialog,id,'visible',not not v) end
  function w:set_enabled(v) return rpc('widget-set',dialog,id,'enabled',not not v) end
  function w:delete() dialog_callbacks[id]=nil; dialog_owners[id]=nil; return rpc('widget-delete',dialog,id) end
  w.__id=id
  return w
end
function vlc.dialog(title)
  local id=rpc('dialog-new',tostring(title or ''))
  local d={}
  function d:add_label(text,...) return widget(id,'label',tostring(text or ''),nil,...) end
  function d:add_html(text,...) return widget(id,'html',tostring(text or ''),nil,...) end
  function d:add_image(path,...)
    local w=widget(id,'image','',nil,...)
    w:set_text(path or '')
    return w
  end
  function d:add_spin_icon(loops,...)
    return widget(id,'spinner',tostring(loops or 0),nil,...)
  end
  function d:add_text_input(text,...) return widget(id,'text',tostring(text or ''),nil,...) end
  function d:add_password(text,...) return widget(id,'password',tostring(text or ''),nil,...) end
  function d:add_check_box(text,checked,...) local w=widget(id,'checkbox',tostring(text or ''),nil,...); w:set_checked(checked); return w end
  function d:add_dropdown(...) return widget(id,'dropdown','',nil,...) end
  function d:add_list(...) return widget(id,'list','',nil,...) end
  function d:add_button(text,callback,...) if type(callback)~='function' then error('Expected button callback') end; return widget(id,'button',tostring(text or ''),callback,...) end
  function d:set_title(text) return rpc('dialog-title',id,tostring(text)) end
  function d:show() return rpc('dialog-visible',id,true) end
  function d:hide() return rpc('dialog-visible',id,false) end
  function d:update() return rpc('dialog-update',id) end
  function d:del_widget(w) return w:delete() end
  function d:delete()
    for key,owner in pairs(dialog_owners) do if owner==id then dialog_owners[key]=nil;dialog_callbacks[key]=nil end end
    return rpc('dialog-delete',id)
  end
  return d
end
function __dk_dialog_event(id, kind)
  if kind=='close' then if type(close)=='function' then close() end
  elseif kind=='click' then local f=dialog_callbacks[id];if f then f() end end
end

function __dk_activate()
  local d=type(descriptor)=='function' and descriptor() or {}
  if type(d)~='table' then error('Invalid descriptor') end
  rpc('descriptor',tostring(d.title or ''),tostring(d.author or ''),tostring(d.version or ''))
  if type(d.capabilities)=='table' then
    for _,cap in ipairs(d.capabilities) do
      if cap=='input-listener' or cap=='playing-listener' or cap=='meta-listener' then
        rpc('event-subscribe',cap)
      end
    end
  end
  if type(activate)=='function' then activate() end
  if type(menu)=='function' then
    local entries=menu(); if type(entries)=='table' then
      for id,label in pairs(entries) do if type(id)=='number' and math.type(id)=='integer' and type(label)=='string' then rpc('menu',id,label) end end
    end
  end
end
function __dk_event(kind, state)
  if kind=='input' then
    if type(input_changed)=='function' then input_changed() end
  elseif kind=='playing' then
    if type(playing_changed)=='function' then playing_changed(state)
    elseif type(status_changed)=='function' then status_changed(state) end
  elseif kind=='meta' then
    if type(meta_changed)=='function' then meta_changed() end
  end
end
function __dk_deactivate() if type(deactivate)=='function' then deactivate() end end
function __dk_trigger(id) if type(trigger_menu)=='function' then trigger_menu(id) else error('No trigger_menu function') end end
'''

class Lua:
    def __init__(self, library, rpc):
        self.lib = C.CDLL(library)
        self.rpc = rpc
        def bind(name, result, *args):
            f = getattr(self.lib, name); f.restype = result; f.argtypes = args; return f
        self.new = bind('luaL_newstate', P)
        self.open = bind('luaL_openlibs', None, P)
        self.close = bind('lua_close', None, P)
        self.load = bind('luaL_loadbufferx', I, P, S, Z, S, S)
        self.call = bind('lua_pcallk', I, P, I, I, I, C.c_ssize_t, P)
        self.top = bind('lua_gettop', I, P)
        self.settop = bind('lua_settop', None, P, I)
        self.type = bind('lua_type', I, P, I)
        self.string = bind('lua_tolstring', P, P, I, C.POINTER(Z))
        self.number = bind('lua_tonumberx', C.c_double, P, I, P)
        self.isinteger = bind('lua_isinteger', I, P, I)
        self.integer = bind('lua_tointegerx', C.c_int64, P, I, P)
        self.boolean = bind('lua_toboolean', I, P, I)
        self.pushnil = bind('lua_pushnil', None, P)
        self.pushbool = bind('lua_pushboolean', None, P, I)
        self.pushnum = bind('lua_pushnumber', None, P, C.c_double)
        self.pushint = bind('lua_pushinteger', None, P, C.c_int64)
        self.pushstr = bind('lua_pushlstring', P, P, S, Z)
        callback_type = C.CFUNCTYPE(I, P)
        self.pushcallback = bind('lua_pushcclosure', None, P, callback_type, I)
        self.globalset = bind('lua_setglobal', None, P, S)
        self.state = self.new()
        if not self.state: raise RuntimeError('Cannot allocate Lua state')
        self.open(self.state)
        self.callback = callback_type(self.dispatch)
        self.pushcallback(self.state, self.callback, 0)
        self.globalset(self.state, b'__dk_rpc')
    def get(self, L, i, binary=False):
        t = self.type(L, i)
        if t == 0: return None
        if t == 1: return bool(self.boolean(L,i))
        if t == 3: return self.integer(L,i,None) if self.isinteger(L,i) else self.number(L,i,None)
        if t == 4:
            n=Z(); p=self.string(L,i,C.byref(n)); data=C.string_at(p,n.value); return data if binary else data.decode('utf-8','replace')
        raise ValueError('Expected a scalar VLC API argument')
    def push(self,L,v):
        if v is None: self.pushnil(L)
        elif isinstance(v,bool): self.pushbool(L,v)
        elif isinstance(v,int) and -(1<<63)<=v<(1<<63): self.pushint(L,v)
        elif isinstance(v,(int,float)): self.pushnum(L,v)
        else:
            data=v if isinstance(v,bytes) else str(v).encode(); self.pushstr(L,data,len(data))
    def dispatch(self,L):
        try:
            op=self.get(L,1)
            binary_index={'net-send':3,'stream-memory':2,'url-decode':2,'url-encode':2,'charset-decode':3}.get(op)
            values=[self.get(L,i,i==binary_index) for i in range(1,self.top(L)+1)]
            self.push(L,self.rpc(*values)); self.pushnil(L)
        except Exception as exc:
            self.pushnil(L); self.push(L,str(exc))
        return 2
    def execute(self, source, name='extension'):
        data=source.encode('utf-8')
        if self.load(self.state,data,len(data),name.encode(),b't') or self.call(self.state,0,0,0,0,None):
            err=self.get(self.state,-1); self.settop(self.state,0); raise RuntimeError(str(err))
    def shutdown(self):
        self.close(self.state)

def runtime():
    base=Path(__file__).resolve().parent.parent
    for folder in (base/'lib',base/'digital-audio'/'lib'):
        for name in ('liblua5.4.so.0','liblua5.3.so.0'):
            if (folder/name).is_file(): return str(folder/name)
    for name in ('lua5.4','lua5.3'):
        lib=ctypes.util.find_library(name)
        if lib: return lib
    raise RuntimeError('Lua 5.4/5.3 runtime unavailable')

def prepare_package(request,root):
    package=request.get('package')
    if package is None:
        return None,None
    if not isinstance(package,dict) or not isinstance(package.get('entry'),str) or not isinstance(package.get('files'),list) or not 1<=len(package['files'])<=512:
        raise ValueError('Invalid Lua package')
    def valid(name):
        return isinstance(name,str) and len(name)<=512 and name.lower().endswith('.lua') and all(part not in ('','.','..') for part in name.split('/')) and not any(c in '\\\\;?' or ord(c)<32 or ord(c)==127 for c in name)
    seen={}
    total=0
    for row in package['files']:
        if not isinstance(row,dict) or not valid(row.get('path')) or not isinstance(row.get('source'),str) or row['path'] in seen:
            raise ValueError('Invalid Lua module')
        data=row['source'].encode('utf-8')
        total+=len(data)
        if len(data)>2*1024*1024 or total>8*1024*1024:
            raise ValueError('Lua package is too large')
        seen[row['path']]=data
    entry=package['entry']
    if not valid(entry) or seen.get(entry)!=request['source'].encode('utf-8'):
        raise ValueError('Invalid Lua package entry')
    for name in seen:
        parts=name.split('/')
        if any('/'.join(parts[:i]) in seen for i in range(1,len(parts))):
            raise ValueError('Lua package path conflict')
    for name,data in seen.items():
        target=root.joinpath(*name.split('/'))
        target.parent.mkdir(parents=True,exist_ok=True)
        with target.open('xb') as handle:
            handle.write(data)
    target=root.joinpath(*entry.split('/'))
    folders=list(dict.fromkeys((target.parent,target.parent/'modules',root,root/'modules')))
    module_path=';'.join(str(folder/pattern) for folder in folders for pattern in ('?.lua','?/init.lua'))
    return target,module_path


def main():
    incoming=os.fdopen(os.dup(0),'r',encoding='utf-8')
    outgoing=os.fdopen(os.dup(1),'w',encoding='utf-8',buffering=1)
    # Native Lua print/io output does not corrupt the JSON channel.
    os.dup2(2,1)
    with open(os.devnull,'rb') as null: os.dup2(null.fileno(),0)
    def send(obj): print(json.dumps(obj,ensure_ascii=False,allow_nan=False),file=outgoing,flush=True)
    def receive():
        line=incoming.readline()
        if not line: raise EOFError('Control channel closed')
        return json.loads(line)
    def rpc(op,*args):
        send({'type':'rpc','op':op,'args':args})
        result=receive()
        if not result.get('ok'): raise RuntimeError(result.get('error','VLC API failed'))
        return result.get('value')
    lua=None; network=None; workspace=None; deactivate_requested=False; module_path=None
    try:
        network=runpy.run_path(str(Path(__file__).resolve().with_name('kinehall-lua-network.py')))['Network']()
        dir_entries=[]
        def dispatch(op,*args):
            nonlocal deactivate_requested
            if op=='deactivate-request':
                deactivate_requested=True
                return True
            if op=='module-path':
                return module_path
            if op=='xml-escape':
                from xml.sax.saxutils import escape
                return escape(args[0],{'"':'&quot;',"'":'&apos;'})
            if op=='xml-unescape':
                import re
                def entity(match):
                    value=match.group(1)
                    if value.startswith('#'):
                        try: return chr(int(value[2:],16) if value.startswith('#x') else int(value[1:]))
                        except (ValueError,OverflowError): return match.group(0)
                    return {'amp':'&','lt':'<','gt':'>','quot':'"','apos':"'"}.get(value,match.group(0))
                return re.sub(r'&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);',entity,args[0])
            if op=='charset-decode':
                return args[1].decode(args[0])
            if op=='rand-number':
                import secrets
                return secrets.randbits(31)
            if op=='rand-bytes':
                if isinstance(args[0],bool) or not isinstance(args[0],int) or not 0<=args[0]<=8*1024*1024:
                    raise ValueError('Invalid random byte count')
                return os.urandom(args[0])
            if op=='fs-dir-count':
                dir_entries[:] = os.listdir(os.path.expanduser(args[0]))
                return len(dir_entries)
            if op=='fs-dir-entry':
                return dir_entries[int(args[0])-1]
            if op=='fs-stat':
                import stat
                info=os.stat(os.path.expanduser(args[0]))
                field=args[1]
                if field=='type':
                    return 'dir' if stat.S_ISDIR(info.st_mode) else 'file' if stat.S_ISREG(info.st_mode) else 'other'
                return getattr(info,'st_'+field)
            if op=='fs-mkdir':
                os.mkdir(os.path.expanduser(args[0]),int(args[1]) if len(args)>1 and args[1] is not None else 0o777)
                return 0
            if op=='fs-unlink':
                os.unlink(os.path.expanduser(args[0]))
                return 0
            if op=='fs-rename':
                os.rename(os.path.expanduser(args[0]),os.path.expanduser(args[1]))
                return 0
            if op=='config-path':
                name=args[0]
                base=Path(__file__).resolve().parent.parent
                user=Path(os.environ['DK_LUA_USER_DATA'])
                locations={'datadir':base,'homedir':Path.home(),'userdatadir':user/'lua-data',
                           'configdir':user/'lua-config','cachedir':user/'lua-cache'}
                directory=locations[name]
                if name in ('userdatadir','configdir','cachedir'):
                    directory.mkdir(parents=True,exist_ok=True)
                return str(directory/str(args[1])) if len(args)>1 and args[1] else str(directory)
            if op=='widget-image-uri':
                name=args[0]
                if not name: return ''
                parsed=urllib.parse.urlsplit(name)
                if parsed.scheme=='file':
                    image=Path(urllib.request.url2pathname(parsed.path))
                else:
                    image=Path(name).expanduser()
                if not image.is_absolute(): image=Path(__file__).resolve().parent.parent/image
                mime=mimetypes.guess_type(str(image))[0]
                if not mime or not mime.startswith('image/'): raise ValueError('Unsupported image type')
                with image.open('rb') as handle:
                    data=handle.read(8*1024*1024+1)
                if len(data)>8*1024*1024: raise ValueError('Extension image exceeds 8 MiB')
                return 'data:'+mime+';base64,'+base64.b64encode(data).decode('ascii')
            if op.startswith(('net-','stream-','url-','directory-','xml-')): return network.dispatch(op,*args)
            return rpc(op,*args)
        request=receive()
        entry=None
        if request.get('package') is not None:
            owned=os.environ.get('DK_LUA_PACKAGE_DIR')
            if owned:
                package_root=Path(owned)
                if package_root.is_symlink() or not package_root.is_dir() or any(package_root.iterdir()):
                    raise ValueError('Invalid package workspace')
            else:
                workspace=tempfile.TemporaryDirectory(prefix='dk-lua-package-')
                package_root=Path(workspace.name)
            entry,module_path=prepare_package(request,package_root)
        lua=Lua(runtime(),dispatch)
        lua.execute(BOOT,'bridge')
        if module_path:
            lua.execute("local p,e=__dk_rpc('module-path'); if e then error(e) end; package.path=p..';'..package.path",'module-path')
        lua.execute(request['source'],'@'+str(entry) if entry else 'extension')
        lua.execute('__dk_activate()','activate')
        def ready_or_stop():
            if deactivate_requested:
                lua.execute('__dk_deactivate()','deactivate'); send({'type':'stopped'}); return True
            send({'type':'ready'}); return False
        if ready_or_stop(): return
        while True:
            command=receive()
            try:
                if command.get('action')=='stop':
                    lua.execute('__dk_deactivate()','deactivate'); send({'type':'stopped'}); break
                if command.get('action')=='invoke':
                    n=command.get('id');
                    if not isinstance(n,int): raise ValueError('Invalid menu ID')
                    lua.execute('__dk_trigger('+str(n)+')','trigger_menu')
                    if ready_or_stop(): break
                elif command.get('action')=='dialog-event':
                    n=command.get('id'); kind=command.get('kind')
                    if not isinstance(n,int) or kind not in ('close','click'): raise ValueError('Invalid dialog event')
                    lua.execute('__dk_dialog_event('+str(n)+','+repr(kind)+')','dialog_event')
                    if ready_or_stop(): break
                elif command.get('action')=='player-event':
                    kind=command.get('kind')
                    state=command.get('state',0)
                    if kind not in ('input','playing','meta') or not isinstance(state,int):
                        raise ValueError('Invalid player event')
                    lua.execute('__dk_event('+repr(kind)+','+str(state)+')','player_event')
                    if ready_or_stop(): break
                else: raise ValueError('Unknown worker action')
            except Exception as exc: send({'type':'error','error':str(exc)}); break
    except EOFError: pass
    except Exception as exc: send({'type':'error','error':str(exc)})
    finally:
        if lua: lua.shutdown()
        if network: network.shutdown()
        if workspace: workspace.cleanup()

if __name__=='__main__': main()
