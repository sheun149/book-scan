"""책 스캔 로컬 검증 — verify_live.py와 같은 시나리오(고정 가이드·연속 촬영·화질)를 로컬 서버에서 돌린다.

verify_live.py는 URL이 127.0.0.1/localhost면 이 프로세스 안에서 정적 서버를 직접 띄우므로,
여기서는 환경변수만 잡아 주고 그대로 실행한다.

    python3 tools/verify_local.py
"""
import os, runpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('BOOKSCAN_URL', 'http://127.0.0.1:8163/')
os.environ.setdefault('BOOKSCAN_OUT', '/workspace/downloads/book-scan-local-v3')
runpy.run_path(os.path.join(ROOT, 'tools', 'verify_live.py'), run_name='__main__')
