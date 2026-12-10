# 개발용 로컬 서버: python3 serve.py  →  http://localhost:8000
# 브라우저가 예전 파일을 캐시해 수정 사항이 안 보이는 문제를 막기 위해 캐시를 끕니다.
import http.server
import socketserver

PORT = 8000


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


socketserver.ThreadingTCPServer.allow_reuse_address = True
with socketserver.ThreadingTCPServer(('', PORT), NoCacheHandler) as httpd:
    print(f'http://localhost:{PORT}')
    httpd.serve_forever()
