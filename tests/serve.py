"""dist/ を、vercel.json と同じヘッダを付けて配る(テスト用)。 python3 tests/serve.py [フォルダ] [ポート]"""
import http.server, json, pathlib, re, sys, threading
ROOT = pathlib.Path(__file__).resolve().parent.parent
RULES = [(re.compile('^' + r['source'] + '$'), r['headers']) for r in json.loads((ROOT / 'vercel.json').read_text())['headers']]

def handler(folder, csp=True):
    class H(http.server.SimpleHTTPRequestHandler):
        extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest': 'application/manifest+json', '.js': 'text/javascript'}
        def __init__(self, *a): super().__init__(*a, directory=str(folder))
        def end_headers(self):
            h = {}
            for rule, items in RULES:
                if rule.match(self.path.split('?')[0]): h.update({i['key']: i['value'] for i in items})
            if not csp: h.pop('Content-Security-Policy', None)
            for k, v in h.items(): self.send_header(k, v)
            super().end_headers()
        def log_message(self, *a): pass
    return H

def start(folder=ROOT / 'dist', port=0, csp=True):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler(folder, csp))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://127.0.0.1:{s.server_port}/'

if __name__ == '__main__':
    s, u = start(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'dist', int(sys.argv[2]) if len(sys.argv) > 2 else 8123)
    print(u); threading.Event().wait()
