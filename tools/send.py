"""Schickt das morgendliche Wecksignal. Inhalt ist nur ein Ersatztext, die Empfehlung rechnet das iPhone selbst aus.
Umgebung: VAPID_PRIVATE, PUSH_SUBS (Codes aus der App, durch Leerzeichen getrennt), TEST=1 für eine Probe."""
import base64, json, os, sys
from pywebpush import WebPushException, webpush

def decode(c):
    assert c.startswith('SKI1.'), 'kein Better-Ski-Code'
    c = c[5:]; return json.loads(base64.b64decode(c + '=' * (-len(c) % 4)))
def message(test):
    return json.dumps({'web_push': 8030, 'mutable': True, 'test': test, 'notification': {'mutable': True,  # innen für ältere iOS-Versionen, außen laut Standard
        'title': 'Better Ski-Test' if test else 'Better Ski', 'lang': 'de', 'body': 'Neue Prognose ist da. Schau kurz in die App.', 'navigate': 'https://nxcolas77.github.io/skitag/'}})
def main():
    subs, bad = os.environ.get('PUSH_SUBS', '').split(), 0
    if not subs: print('Noch kein Gerät eingerichtet.'); return
    for i, c in enumerate(subs, 1):  # nie Adressen ausgeben: das Protokoll ist öffentlich
        try:
            r = webpush(decode(c), message(os.environ.get('TEST') == '1'), vapid_private_key=os.environ['VAPID_PRIVATE'],
                        vapid_claims={'sub': 'https://nxcolas77.github.io'}, ttl=6 * 3600, headers={'Urgency': 'high'}, timeout=20)
            print(f'Gerät {i}: gesendet ({r.status_code})')
        except WebPushException as e:
            code = e.response.status_code if e.response is not None else None
            if code in (404, 410): print(f'Gerät {i}: abgemeldet, nichts zu tun')
            else: bad += 1; print(f'Gerät {i}: Fehler {code}')
        except Exception as e: bad += 1; print(f'Gerät {i}: Fehler {type(e).__name__}')

    sys.exit(1 if bad else 0)
if __name__ == '__main__': main()
