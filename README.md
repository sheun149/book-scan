# 책 스캔 (book-scan)

책장을 넘기기만 하면 알아서 찍히는 책 스캐너 PWA. 승인된 시안(`book-scan-preview`)의 UI를 그대로 살려 실제로 동작하게 만든 버전입니다.

- 앱: https://sheun149.github.io/book-scan/
- 만든 날: 2026-12-15

## 실제로 되는 것

| 기능 | 구현 |
|---|---|
| 카메라 | `getUserMedia({ video: { facingMode: 'environment' } })` 후면 카메라, 실패하면 사진 불러오기로 대체 |
| 자동 넘김 스캔 | 140ms마다 160×120으로 줄여 프레임 간 평균 절대 차분(MAD) 계산 → 넘김(모션) 감지 → `정지 확인 0.8/1.2/2초` 유지되면 풀해상도 촬영 → 쿨다운 + 다음 넘김 대기 |
| 셔터음 | Web Audio로 만든 짧은 '찰칵' (설정에서 끌 수 있음) |
| 원근 보정 | 4점 코너를 호모그래피(8×8 선형계)로 풀어 역방향 매핑 + 양선형 보간. 밝기 기반 자동 4점 인식 |
| 필터 | Canvas 픽셀 연산 — 원본 / 문서 선명(2–98% 히스토그램 정규화 + 언샤프) / 흑백(적분 이미지 적응형 이진화) |
| 곡면 펴기·그림자 완화 | 가장자리 감광 보정·아래쪽 명암 보정 (약식, 화면에도 '약식' 표기) |
| 양면 분할 | 펼친 책을 좌/우 두 페이지로 잘라 저장 |
| 한글 OCR | Tesseract.js (kor + chi_tra + eng) 로컬 번들, 진행률 표시, 복사/txt 저장 |
| PDF | jsPDF로 실제 PDF 다운로드 (A4·원본 비율, 표준 화질) |
| 저장 | IndexedDB (책·페이지·썸네일 Blob, 설정) — 새로고침·재방문에도 유지 |
| PWA | manifest + service worker (앱 껍데기 캐시, 화면 이동은 네트워크 우선) |

## 솔직한 한계

- 딥러닝 곡면 펴기·손가락 지우기는 없다. 가장자리 밝기 보정으로 대신하며 화면에 `약식`으로 표시한다.
- OCR은 브라우저에서 도는 Tesseract 모델이라 조명·종이·한자 획에 따라 오타가 난다. 한자는 `chi_tra` 모델을 함께 써서 보완했다.
- 고화질 PDF는 Pro 자리만 만들어 두고 잠가 두었다(표준 화질로 저장됨).
- 첫 OCR 때 모델(약 11MB)을 내려받는다. 이후에는 캐시에서 바로 쓴다.

## 구조

```
index.html          화면 (카메라/보정/페이지/서재 + 시트)
styles.css          시안 스타일 + 실제 앱 확장
app.js              카메라·자동감지·원근변환·필터·OCR·PDF·IndexedDB
manifest.json sw.js PWA
vendor/             jsPDF, Tesseract.js + core (로컬 번들)
tessdata/           kor/chi_tra/eng 학습 데이터
tools/              검증 스크립트 (verify_local.py), 테스트 이미지 생성
```

## 검증

`tools/verify_local.py` — 로컬 서버 + Playwright(가짜 카메라 canvas.captureStream)로
새 책 → 자동 넘김 촬영 → 코너 드래그 → 필터 → 저장(양면 분할) → 사진 불러오기 → OCR → PDF → 새로고침 후 유지까지 확인한다.
