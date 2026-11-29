#!/usr/bin/env python3
"""Run a trusted VLC Lua extension in its own Lua process."""
import ctypes as C
import ctypes.util
import json
import os
from pathlib import Path
import sys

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
    status=function() return status('state') end,
  },
  volume = {
    get=function() return math.floor((status('volume') or 0)*256/100+0.5) end,
    set=function(v) return command('volume',math.floor(v*100/256+0.5)) end,
  },
  msg = {}, input = {}, object = {}, var = {}, misc = {},
}
function vlc.volume.up(n) return vlc.volume.set(vlc.volume.get()+(n or 1)*10) end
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
  error('VLC variable not implemented: '..tostring(name))
end
function vlc.var.set(_, name, value)
  if name=='time' then return command('seek',value/1000000) end
  if name=='position' then return command('seek',value*(status('duration') or 0)) end
  error('VLC variable not implemented: '..tostring(name))
end
function vlc.misc.mdate() return rpc('clock') end
function vlc.misc.mwait(t) return rpc('wait',t) end
vlc.version=function() return 'DK Kinehall VLC API bridge 1' end
function __dk_activate()
  local d=type(descriptor)=='function' and descriptor() or {}
  if type(d)~='table' then error('Invalid descriptor') end
  rpc('descriptor',tostring(d.title or ''),tostring(d.author or ''),tostring(d.version or ''))
  if type(activate)=='function' then activate() end
  if type(menu)=='function' then
    local entries=menu(); if type(entries)=='table' then
      for id,label in pairs(entries) do if type(id)=='number' and math.type(id)=='integer' and type(label)=='string' then rpc('menu',id,label) end end
    end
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
        self.boolean = bind('lua_toboolean', I, P, I)
        self.pushnil = bind('lua_pushnil', None, P)
        self.pushbool = bind('lua_pushboolean', None, P, I)
        self.pushnum = bind('lua_pushnumber', None, P, C.c_double)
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
    def get(self, L, i):
        t = self.type(L, i)
        if t == 0: return None
        if t == 1: return bool(self.boolean(L,i))
        if t == 3: return self.number(L,i,None)
        if t == 4:
            n=Z(); p=self.string(L,i,C.byref(n)); return C.string_at(p,n.value).decode('utf-8','replace')
        raise ValueError('Expected a scalar VLC API argument')
    def push(self,L,v):
        if v is None: self.pushnil(L)
        elif isinstance(v,bool): self.pushbool(L,v)
        elif isinstance(v,(int,float)): self.pushnum(L,v)
        else:
            data=str(v).encode(); self.pushstr(L,data,len(data))
    def dispatch(self,L):
        try:
            values=[self.get(L,i) for i in range(1,self.top(L)+1)]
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
    lua=None
    try:
        request=receive(); lua=Lua(runtime(),rpc)
        lua.execute(BOOT,'bridge'); lua.execute(request['source']); lua.execute('__dk_activate()','activate')
        send({'type':'ready'})
        while True:
            command=receive()
            try:
                if command.get('action')=='stop':
                    lua.execute('__dk_deactivate()','deactivate'); send({'type':'stopped'}); break
                if command.get('action')=='invoke':
                    n=command.get('id');
                    if not isinstance(n,int): raise ValueError('Invalid menu ID')
                    lua.execute('__dk_trigger('+str(n)+')','trigger_menu'); send({'type':'ready'})
                else: raise ValueError('Unknown worker action')
            except Exception as exc: send({'type':'error','error':str(exc)}); break
    except EOFError: pass
    except Exception as exc: send({'type':'error','error':str(exc)})
    finally:
        if lua: lua.shutdown()

if __name__=='__main__': main()
