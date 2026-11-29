#!/usr/bin/env python3
"""Local integration fixtures for the VLC networking backend; no Internet."""
import http.server
from pathlib import Path
import runpy
import select
import tempfile
import threading

Network=runpy.run_path(str(Path(__file__).resolve().parent.parent/'kinehall-lua-network.py'))['Network']
n=Network()
d=n.dispatch
payload=b'abc\x00\xff\r\nsecond\nlast'

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path=='/redirect':
            self.send_response(302)
            self.send_header('Location','/sample')
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Length',str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)
    def log_message(self,*args): pass

server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
try:
    a=d('stream-memory',payload)
    assert d('stream-size',a)==len(payload)
    assert d('stream-read',a,5)==b'abc\x00\xff'
    assert d('stream-seek',a,0)
    assert d('stream-line',a)==b'abc\x00\xff'
    assert d('stream-line',a)==b'second'
    assert d('stream-line',a)==b'last'
    assert d('stream-line',a) is None
    assert d('stream-seek',a,999) is None
    d('stream-close',a)
    b=d('stream-open',f'http://127.0.0.1:{server.server_port}/redirect')
    assert d('stream-size',b)==len(payload)
    assert d('stream-line',b)==b'abc\x00\xff'
    assert d('stream-seek',b,0)
    assert d('stream-read',b,len(payload))==payload
    assert d('stream-read',b,1) is None
    d('stream-close',b)
    with tempfile.TemporaryDirectory() as temp:
        p=Path(temp)/'test file.bin'
        p.write_bytes(payload)
        c=d('stream-open',str(p))
        assert d('stream-read',c,100)==payload
        d('stream-close',c)
        c=d('stream-open',p.as_uri())
        assert d('stream-size',c)==len(payload)
        d('stream-close',c)
    listener=d('net-listen','127.0.0.1',0)
    port=n.handles[listener].getsockname()[1]
    client=d('net-connect','127.0.0.1',port)
    assert client>0
    assert d('net-poll',listener,select.POLLIN)==1
    accepted=d('net-accept',listener)
    assert d('net-send',client,payload)==len(payload)
    assert d('net-poll',accepted,select.POLLIN)==1
    assert d('net-revents',accepted)&select.POLLIN
    assert d('net-recv',accepted,len(payload))==payload
    assert d('net-send',accepted,b'xyz',2)==2
    assert d('net-recv',client,2)==b'xy'
    d('net-close',client)
    assert d('net-recv',accepted,1)==b''
    assert d('net-poll',client,select.POLLIN)==1
    assert d('net-revents',client)==select.POLLNVAL
    assert d('url-encode',b'\xff /')=='%FF%20%2F'
    assert d('url-decode',b'%FF%20%2F')==b'\xff /'
    assert d('url-field','https://u:p@example.org:8443/a?q=1','port')==8443
finally:
    n.shutdown()
    server.shutdown()
    server.server_close()
assert not n.handles
print('PASS: VLC networking backend local fixtures')
