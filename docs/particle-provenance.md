# Particle experience provenance

## 홈의 물총새와 깃털

이 홈을 위해 이미지 생성 도구로 만든 흑백 물총새 자료를 `assets/art/kingfisher.png`에 보관한다. Hugo가 배포용 JPEG 한 장을 만든다. 원본 PNG는 배포 디렉터리에 복사하지 않는다.

- `assets/js/landing/cloud.js`는 명암에 따라 점을 배치한다. 머리와 가슴의 깊이, 양쪽 날개와 꼬리의 위치, 눈의 반사광, 물결 여덟 겹은 코드에서 계산한다. 일반 렌더링에서는 GPU에 점의 좌표와 속성만 올린다.
- `letters.js`는 실제 제목, 링크, 메뉴 버튼을 측정한다. 로컬 Instrument Serif italic과 시스템 산세리프 글꼴의 획을 샘플링하고 아이콘은 선분을 따라 점을 놓는다. 기존 `morph.js`의 순위 대응으로 두 상태의 점을 짝짓는다.
- `scatter.js`는 마우스의 이동 경로를 따라 점마다 속도를 더하고 감쇠 스프링으로 위치를 복원한다. 첫 화면과 읽기 영역 모두 같은 계산을 쓴다.
- `shaders.js`와 `renderer.js`가 날갯짓, 물결과 글자 전환 위에 입자의 변위를 더한다. WebGL이 없으면 같은 점을 Canvas 2D에 그린다. 렌더링을 시작하기 전이나 JavaScript가 꺼진 환경에서는 정지한 그림과 HTML 메뉴를 보여 준다.
- `feather.js`는 두 개의 3차 베지에 곡선으로 깃대를 만들고 양쪽의 깃가지를 따라 점을 놓는다. 별도 이미지 없이 깊이와 휘어짐, 겹치는 점의 밝기를 계산한다.
- `journal.js`는 깃털, 영문 표제, 글 번호와 서명의 점을 읽기 영역에 배치한다. 링크 화살표는 SVG 경로를, 구분선은 CSS 간격을 따라 점을 놓는다.
- `ink-renderer.js`는 읽기 영역과 첫 화면의 Canvas 2D 대체 렌더링에서 흰 점이 덮는 면적을 픽셀별로 계산해 한 번에 그린다.
- `index.js`는 입력과 화면 크기, 첫 화면의 노출 여부, 동작 줄이기, 탭 상태에 따라 렌더링을 제어한다. Tour의 장면 엔진은 홈에서 불러오지 않는다.

## Tour에서 참고한 사용자 제공 자료

사용자가 이 프로젝트의 동작·시각 참고 자료로 제공한 로컬 `video-site-replica/dist/`의 세 파일을 확인했다.

| Reference file | SHA-256 | 참고한 범위 |
| --- | --- | --- |
| `particles.js` | `0b9fc501b2fda31624c4d7b4c316f04a186e5836f0bd4cb67c4e5ed14d79e61d` | 하나의 WebGL 입자 풀, 장면별 target geometry, spring·pointer·ripple motion, Canvas 2D fallback |
| `app.js` | `71862e9302280f820c1feb73a7eef73868b136df1cecfa020cd7288db145fce8` | scroll progress, 여섯 장면 상태, 현재 장면 접근성, 장면 내비게이션, 테마와 입력 이벤트 연결 |
| `style.css` | `8e0c6f26b70a6792e7da9883a845afefee49c5ae7371eaa5c389c131fe652fd6` | 전체 화면 고정 canvas, scene overlay, ink/paper 팔레트, 작은 레이블과 넓은 여백, 검색 pill 배치 |

이 폴더에서 해당 소스의 라이선스를 설명하는 파일은 확인하지 못했다. 따라서 라이선스는 **unknown**으로 기록하며, 사용자 제공 및 기술적 출처를 기록하는 것이 사용·재배포 권리를 주장하는 것은 아니다.

## Tour와 글 페이지의 구현

2026-09-28에 재설계한 여섯 장면은 지금은 `/tour/`에서 실행한다. 관련 파일은 다음과 같다.

- `assets/js/particles.js`: 하나의 입자 풀, WebGL·Canvas 2D 렌더러, 장면 사이의 슬롯 배정, 포인터·파문 변위, 수면 반영 패스, 글 읽기 전환
- `assets/js/morph.js`: Knothe–Rosenblatt 순위 대응, 5차 이징, 비행 곡선
- `assets/js/scenes/kingfisher.js`: 00 장면의 `Alcedo` 제목·가지·수면·물보라·빛줄기와 잠수 뒤의 하강, 그리고 모든 장면을 따라다니는 동반자 물총새(연못 잠수, 물속 헤엄과 거품, 구조물을 붙잡는 자리와 그 사이 경로, 검색 알약으로의 잠수)
- `assets/js/scenes/story.js`, `assets/js/scenes/shapes.js`: 01–05 장면의 형태
- `assets/js/experience.js`, `assets/css/experience.css`: 스크롤 스프링, 장면 문구의 등장·퇴장, 접근성, 대체 경로
- `assets/js/kingfisher-mark.js`: 정적 페이지 푸터·소개·404의 작은 입자 물총새

참고 소스에서 이어받은 것은 구조적인 방식이다. 전체 화면에 고정된 하나의 WebGL 입자 풀, 스크롤 진행값에 따른 장면 전환, 포인터 반발과 클릭 파문, Canvas 2D 대체, 짙은 먹색 바탕과 작은 모노 라벨의 단순한 배치가 여기에 해당한다. 참고 소스의 제품 이름, 문구, 폼 동작과 장면 의미는 가져오지 않았다.

물총새의 윤곽은 이 사이트를 위해 새로 그린 벡터 경로(1000×700 설계 좌표, `scenes/kingfisher.js`의 `PATHS`)다. 사진이나 다른 작품을 따라 그리지 않았다. 장면 순서는 다음과 같다.

1. 가운데의 `Alcedo` 제목, 오른쪽 아래 가지 위의 작은 물총새와 수면, 반영
2. 네트워크 트리
3. 프로젝트 위젯과 `hugo.toml` 코드
4. 노트 두 장
5. 실험 → Hugo·Velog·GitHub → 기록의 발행 흐름
6. 검색 알약

입자 좌표는 로컬 DOM 레이아웃과 viewport에서 다시 계산한다. 위젯·노트·흐름 노드·검색 알약은 실제 HTML 요소의 위치를 측정해 그 주변을 그린다.

## Tour에서 입자를 공유하는 방식

여섯 장면은 서로 다른 입자 인스턴스를 만들지 않는다. breakpoint가 바뀌어 pool을 다시 할당하는 경우를 제외하면 같은 particle buffer가 장면 진행값에 따라 다음 target으로 이동한다. `/tour/#intro`에 진입하면 입자 제목 `Alcedo`와 작은 입자 물총새만 보이고, 헤더와 장면 내비게이션은 첫 장면을 벗어난 뒤 나타난다. 이 장면은 분리 전 홈의 글꼴·크기·위치를 유지한다. 물총새는 풀의 14%(최소 360개)를 자기 몫으로 계속 쓰며 장면 사이의 슬롯 배정에서 빠지고, 여섯 장면 내내 같은 입자로 남는다.

DOM section은 캔버스가 담당하지 않는 제목, 설명, 링크, 검색 입력과 접근성 이름을 제공한다. WebGL을 사용할 수 없으면 Canvas 2D renderer를 시도하고, renderer가 준비되지 않거나 초기화가 실패하면 향상 클래스를 제거해 이 section을 일반 문서 흐름으로 되돌리는 것이 설계 계약이다. reduced motion에서는 animation loop 대신 현재 target의 정적 frame을 사용한다.

## Font licensing

참고 파티클 소스와 사이트 폰트의 출처는 별개다. Instrument Serif와 자체 호스팅한 Noto Serif KR WOFF2 subset은 `static/fonts/`에 각각의 SIL Open Font License 1.1 문서를 포함한다. 이 폰트 라이선스는 참고 파티클 소스에 적용되지 않으며 그 소스의 unknown 라이선스 상태를 바꾸지 않는다.

## 포트폴리오의 고정 자료

- `static/alcedo-preview.png`는 이 사이트의 첫 화면을 Chromium 156에서 1200×630 CSS 픽셀, 기기 배율 2, 동작 줄이기, WebGL로 렌더링한 공유용 캡처다. HTML의 Open Graph와 Twitter 카드가 같은 파일을 참조한다.
- `assets/art/particle-study.png`는 [표본 계산 코드](https://github.com/helloalcedo/homelab-notes/blob/d527850fe3f4afde0a993252eb9a4ff38faca80e/assets/js/density-study.js)를 실행한 Canvas 2D 화면이다. 가로 390px, 세로 844px인 화면에서 픽셀 비율을 2로 놓은 표본 77,205개로 만들었다. 왼쪽은 전체, 오른쪽은 눈 주변의 4배 확대다. 가로 780px로 캡처해 스크립트나 그래픽을 사용할 수 없을 때 보여 준다. 두 PNG의 `Source` 항목에 생성 기준을 기록했다.
- `static/alcedo-portfolio.pdf`는 2026년 12월 30일의 요약본이다. 인쇄용 HTML을 Chromium에서 A4로 출력했다. 표지의 물총새는 `landing/cloud.js`의 새 표본을 밝은 종이에 검은 점으로 다시 그렸다. QR은 `qrcode` 1.5.4로 [프로젝트 목록](https://helloalcedo.github.io/homelab-notes/#reading) 주소를 인코딩했다. 실험 결과·코드·원자료 링크와 QR은 PDF를 바꿀 때 함께 확인한다.

## 한글 우선 글꼴 만들기

[Google Fonts의 Noto Serif KR 가변 원본](https://github.com/google/fonts/blob/8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5/ofl/notoserifkr/NotoSerifKR%5Bwght%5D.ttf)을 사용했다. SHA-256은 `11f8d5de6f1b79195efba3828aaa2ec95c1178f5ae976fb23c8d53250a9938f3`이다. 원본 라이선스는 `static/fonts/noto-serif-kr-LICENSE.txt`와 일치한다.

사이트에서 쓰는 음절 구성이 크게 바뀌면 아래 순서로 갱신할 수 있다. 저장소 루트에서 실행한다. 생성할 때 fontTools 4.57과 Brotli 1.1.0을 사용했다. 배포 시에는 두 도구와 원본 TTF가 필요하지 않다.

```sh
make build
python3 scripts/subset_type.py /path/to/NotoSerifKR.ttf public
make check
```

스크립트는 홈페이지에 실제로 나온 음절을 `ko-cover.woff2`, 다른 화면에서만 쓰는 음절을 `ko-reading.woff2`로 내보낸다. `assets/css/priority-fonts.css`의 `unicode-range`가 이 범위를 지정한다. 원본 글꼴 해시나 출력의 글자 집합이 다르면 생성을 중단한다. 새로운 음절과 동적 검색 결과는 기존 자체 호스팅 글꼴을 계속 사용한다.

## Validation status

이 문서는 출처와 구현 의도를 기록한다. 실제로 실행한 브라우저 검증은 `docs/design.md`의 검증 기록에 적는다. GitHub Pages 배포는 별도로 확인하기 전까지 완료로 주장하지 않는다.
