# 책 스캔 (book-scan)

책장을 넘기기만 하면 알아서 찍히는 책 스캐너 PWA. 승인된 시안(`book-scan-preview`)의 UI를 그대로 살려 실제로 동작하게 만든 버전입니다.

- 앱: https://sheun149.github.io/book-scan/
- 만든 날: 2026-12-15

## 실제로 되는 것

| 기능 | 구현 |
|---|---|
| 카메라 | 후면 카메라 `facingMode: environment`, 해상도는 기기 최대치(4K/1080p 요청 후 `getCapabilities`·`applyConstraints`로 한 번 더 끌어올림), 연속 자동초점 |
| 책 영역 실시간 인식 | 화면 고정 네모 없음. 300ms마다 240px 프레임을 Otsu 이진화 → 가장 큰 밝은 덩어리(책·종이)의 4점 외곽선을 찾아 오버레이로 그리고, 촬영 시 그 4점으로 잘라낸다 |
| 자동 넘김 연속 촬영 | 140ms마다 160×120 프레임간 평균 절대 차분(MAD) → 넘김 감지 → `정지 확인 0.8/1.2/2초` 유지되면 촬영 → **카메라 화면을 벗어나지 않고** 저장(배지 +1, '찰각·N장째') → 다음 넘김 대기 |
| 셔터음 | Web Audio로 만든 짧은 '찰칵' + 진동 (설정에서 끌 수 있음) |
| 원근 보정 | 4점 코너를 호모그래피(8×8 선형계)로 풀어 역방향 매핑 + 양선형 보간. 촬영 시 잡은 4점이 보정 화면에 그대로 뜬다 |
| 필터 | Canvas 픽셀 연산 — 원본 / 문서 선명(**종이 밝기를 국소 추정해 그 기준으로 나눈 뒤 완만한 S커브 + 반경 1 언샤프**) / 흑백(적분 이미지 적응형 이진화) |
| 화질 | 책 영역이 실제로 차지한 센서 픽셀만큼 출력(최대 2600×3200, 축소·업스케일 없음), JPEG 품질 0.92 |
| 곡면 펴기·그림자 완화 | 가장자리 감광 보정·아래쪽 명암 보정 (약식, 화면에도 '약식' 표기) |
| 양면 분할 | 펼친 책을 좌/우 두 페이지로 잘라 저장 |
| 한글 OCR | Tesseract.js (kor + chi_tra + eng) 로컬 번들, 진행률 표시, 복사/txt 저장 |
| PDF | jsPDF로 실제 PDF 다운로드 (A4·원본 비율, 표준 화질) |
| 저장 | IndexedDB (책·페이지·썸네일 Blob, 설정) — 새로고침·재방문에도 유지 |
| PWA | manifest + service worker (앱 껍데기 캐시, 화면·코드는 네트워크 우선, `book-scan-v3`) |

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
책 위치를 옮겨 가며 ① 실시간 4점 인식이 책을 따라오는지 ② 자동 스캔에서 카메라를 벗어나지 않고 3장 연속으로 찍히는지 ③ 저장된 스캔이 원본 해상도인지 확인한다.
`tools/verify_live.py` — 같은 시나리오를 라이브(GitHub Pages) URL에서 돌리고 스크린샷·저장 이미지를 `downloads/book-scan-live-v2/`에 남긴다.

```
python3 tools/verify_local.py
python3 tools/verify_live.py
```
