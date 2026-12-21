"""Rundlauf ohne echtes Gerät: lokaler Empfänger entschlüsselt die Nachricht und prüft die Signaturkopfzeile."""
import base64, http.server, json, os, threading, http_ece
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.serialization import Encoding, PublicFormat
b = lambda x: base64.urlsafe_b64encode(x).rstrip(b'=').decode()
k = ec.generate_private_key(ec.SECP256R1()); auth = os.urandom(16); got = {}
class H(http.server.BaseHTTPRequestHandler):
    def do_POST(s): got.update(body=s.rfile.read(int(s.headers['Content-Length'])), h=dict(s.headers)); s.send_response(201); s.end_headers()
    def log_message(s, *a): pass
srv = http.server.HTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
sub = {'endpoint': f'http://127.0.0.1:{srv.server_port}/x', 'keys': {'p256dh': b(k.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)), 'auth': b(auth)}}
os.environ['PUSH_SUBS'] = 'SKI1.' + base64.b64encode(json.dumps(sub).encode()).decode().rstrip('='); os.environ['TEST'] = '1'
import send
from py_vapid import VapidException
_w = send.webpush
def webpush(*x, **k):
    try: return _w(*x, **k)
    except VapidException as e: print('Grund:', str(e)[:120]); raise
send.webpush = webpush
try: send.main()
except SystemExit as e: assert e.code == 0, 'Versand fehlgeschlagen'
m = json.loads(http_ece.decrypt(got['body'], private_key=k, auth_secret=auth, version='aes128gcm'))
assert m['web_push'] == 8030 and m['mutable'] is True and m['notification']['mutable'] is True and m['test'] and m['notification']['title']
pub = open(os.path.join(os.path.dirname(__file__), '..', 'push.js')).read().split("KEY = '")[1].split("'")[0]
a = next(v for n, v in got['h'].items() if n.lower() == 'authorization'); assert pub in a, 'Schlüssel in App und Secret passen nicht zusammen'
print('Rundlauf ok: verschlüsselt, entschlüsselt, Schlüsselpaar passt')
