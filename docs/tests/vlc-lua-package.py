#!/usr/bin/env python3
"""Source-package lifecycle regression; requires Python and Lua 5.3/5.4."""
import json
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path

worker=Path(__file__).resolve().parent.parent/'kinehall-lua.py'
prepare=runpy.run_path(str(worker))['prepare_package']
source="""local helper=require('helper')
local nested=require('nested')
function descriptor() return {title='Package fixture'} end
function activate()
  assert(helper.value+nested.value==42)
  assert(vlc.keep_alive())
  vlc.deactivate()
end
function deactivate() vlc.msg.info('cleanup fixture') end
"""
files=[{'path':'main.lua','source':source},{'path':'modules/helper.lua','source':'return {value=40}'},{'path':'modules/nested/init.lua','source':'return {value=2}'}]
request={'source':source,'package':{'entry':'main.lua','files':files}}
with tempfile.TemporaryDirectory() as temp:
    entry,paths=prepare(request,Path(temp))
    assert entry.read_text()==source and 'modules/?.lua' in paths
    assert (Path(temp)/'modules/nested/init.lua').read_text()=='return {value=2}'
for bad in ('../escape.lua','/absolute.lua','x/../escape.lua','x\\escape.lua','x;bad.lua'):
    with tempfile.TemporaryDirectory() as temp:
        broken={'source':source,'package':{'entry':'main.lua','files':files+[{'path':bad,'source':'return 1'}]}}
        try: prepare(broken,Path(temp))
        except ValueError: pass
        else: raise AssertionError('Accepted unsafe package path '+bad)
replies=[request,{'ok':True,'value':True},{'ok':True,'value':True}]
result=subprocess.run([sys.executable,'-I',str(worker)],input=''.join(json.dumps(x)+'\n' for x in replies),text=True,capture_output=True,timeout=15,check=True)
events=[json.loads(line) for line in result.stdout.splitlines()]
assert [row['type'] for row in events]==['rpc','rpc','stopped'],events
assert events[0]['op']=='descriptor'
assert events[1]['op']=='message' and events[1]['args'][1]=='cleanup fixture'
print('PASS: Lua package and self-deactivation')
