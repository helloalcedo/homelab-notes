# Alcedo · Homelab Notes

[포트폴리오 열기](https://helloalcedo.github.io/homelab-notes/) · [프로젝트 바로 보기](https://helloalcedo.github.io/homelab-notes/#reading) · [A4 한 장 요약](https://helloalcedo.github.io/homelab-notes/alcedo-portfolio.pdf) · [기술 노트](https://helloalcedo.github.io/homelab-notes/notes/)

이 사이트의 소스와 빌드 결과로 두 가지 질문을 검증했습니다. 원본 폴더를 잃어도 백업이 맞는지 확인할 수 있을까요? 빌드가 성공한 뒤 검색에 필요한 파일이 사라지면 배포를 멈출 수 있을까요?

| 프로젝트 | 실제로 확인한 범위 | 근거 |
| --- | --- | --- |
| [Git 백업 복원 검사기](https://helloalcedo.github.io/homelab-notes/projects/restore-check/) | 커밋 `3d8a1a0`의 추적 파일 223개를 ZIP과 대조했습니다. 누락, 추가, 1바이트 변경, 다른 커밋을 구분했습니다. | [검사 코드](scripts/restore_check.py) · [결과](static/evidence/restore-3d8a1a0.json) |
| [홈랩 노트 배포 자동화](https://helloalcedo.github.io/homelab-notes/projects/building-a-record-system/) | 동일한 빌드 사본에 오류를 하나씩 넣었습니다. 기존 검사는 4가지 중 1가지를, 개선한 검사는 4가지를 모두 차단했습니다. | [검사 코드](scripts/verify-site.py) · [결과](static/evidence/release-3d8a1a0.json) |

두 실험 모두 정상 사본을 먼저 검사합니다. 테스트에서 선택한 네 조건만 비교했으며, 실제 서비스의 복구 시간이나 전체 오류 탐지율은 측정하지 않았습니다. [개인 프로젝트의 작업 범위](https://helloalcedo.github.io/homelab-notes/about/)에서 도구와 작성 방식을 확인할 수 있습니다.

[![검은 수면 위의 입자 물총새와 Alcedo 포트폴리오 첫 화면](static/alcedo-preview.png)](https://helloalcedo.github.io/homelab-notes/)

## 실험 재현

Linux에서 Git 2.56.1, Python 3.12.14, [Hugo 0.166.0](https://github.com/gohugoio/hugo/releases/tag/v0.166.0), GNU Make로 실행했습니다. Hugo는 일반 빌드를 사용할 수 있습니다. Python 검사기는 표준 라이브러리만 사용합니다.

```sh
git clone https://github.com/helloalcedo/homelab-notes.git
cd homelab-notes
make check
make evidence
```

- `make check`는 현재 코드로 단위 테스트와 프로덕션 빌드를 실행합니다. 사이트 하위 경로, 내부 링크, 중복 ID, canonical URL, 검색 색인과 실제 글 목록, 스크립트·스타일의 무결성, 초안 제외를 검사합니다.
- `make evidence`는 [기준 커밋](https://github.com/helloalcedo/homelab-notes/tree/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d)을 읽어 임시 디렉터리에서 두 실험을 실행합니다. 전체 Git 이력이 필요합니다. 결과가 저장된 두 JSON과 같으면 `restore matched`와 `release matched`로 시작하는 두 줄을 출력하고 종료합니다. 파일이 다르면 차이를 출력하고 실패합니다.
- 개별 결과는 `python3 scripts/restore_drill.py` 또는 `python3 scripts/release_drill.py`로 확인합니다. 배포 실험은 파일을 한 가지씩 바꾸고 매번 원래 상태로 복구합니다. 공개 사이트에는 쓰지 않습니다.

다른 백업에 검사기를 쓸 때는 별도로 기록한 **전체 커밋 ID**를 `EXPECTED_COMMIT`에 지정합니다. 신뢰할 수 있는 독립형 Git 번들과 같은 시점에 만든 ZIP을 준비합니다. 번들에는 `HEAD` 또는 브랜치 하나가 있어야 합니다. ZIP 내부의 최상위 폴더가 `homelab-notes/`와 다르면 `--prefix`에 정확한 이름과 끝의 슬래시를 지정합니다.

```sh
python3 scripts/restore_check.py site.bundle site.zip --commit "$EXPECTED_COMMIT"
```

복원한 버전과 파일 목록·내용이 일치하면 `0`, 불일치하거나 지원하지 않는 입력이면 `1`, 실행을 완료하지 못하면 `2`로 종료합니다. UTF-8 경로의 일반 파일이 대상입니다. Git 외부 데이터와 서비스 설정은 별도로 백업해야 합니다.

## 화면에서 확인할 수 있는 동작

- [첫 화면](https://helloalcedo.github.io/homelab-notes/)의 물총새와 글자는 마우스를 따라 흩어졌다가 돌아오는 흰 입자입니다. [픽셀 밀도 실험](https://helloalcedo.github.io/homelab-notes/notes/mobile-particles/#study)에서 같은 물총새의 눈과 깃털을 확대해 비교할 수 있습니다.
- [노트 읽기](https://helloalcedo.github.io/homelab-notes/notes/reader-retry/)에서 다음 글을 받지 못하면 주소와 스크롤 위치를 유지합니다. 검색 색인이 없을 때는 [전체 글 목록](https://helloalcedo.github.io/homelab-notes/search/)에서 선택할 수 있습니다.
- [Tour](https://helloalcedo.github.io/homelab-notes/tour/#lab)는 여섯 장면으로 구성합니다. 이전 홈의 `#lab`, `#work`, `#notes` 링크도 해당 장면으로 이어집니다. 메뉴는 `Esc`로 닫고 검색은 `/`, `Ctrl+K` 또는 `⌘K`로 엽니다.
- 동작 줄이기, 고대비 화면, Canvas 2D, JavaScript가 꺼진 환경도 고려했습니다. [디자인 기준과 확인 기록](docs/design.md) · [입자와 글꼴의 출처](docs/particle-provenance.md)

선택 검사는 Node.js 22.7 이상 또는 Python용 Playwright와 Chromium으로 실행합니다. 일반 빌드에는 이 도구들이 필요하지 않습니다.

```sh
node --test scripts/tests/*.mjs
python3 scripts/tests/browser_harden.py
python3 scripts/tests/browser_fonts.py
```

`browser_harden.py`는 터치 취소, 검색 실패, 노트 전환, 프로젝트와 PDF 경로, 입자 실험의 화면 복구, 이전 주소에서의 Tour 장면 이동을 확인합니다. `browser_fonts.py`는 같은 내용을 두 번 빌드해 글꼴 규칙만 바꿉니다. 2026년 12월 30일 Chromium 156에서 첫 방문 시 홈의 글꼴 요청은 15회에서 3회로, 글꼴 응답 본문은 606,020바이트에서 144,228바이트로 줄었습니다. [측정 조건과 한계](docs/design.md#font-measurement)를 함께 확인하세요.

## 글 작성과 미리보기

```sh
make serve
make new-note SLUG=backup-check
make new-project SLUG=restore-lab
```

`make serve`는 초안도 보여 줍니다. Hugo가 다른 경로에 있다면 `HUGO_BIN=/path/to/hugo make check`처럼 지정합니다.

1. [작성 가이드](docs/writing-guide.md)에 따라 `content/projects/`에는 설계·구현·검증을, `content/notes/`에는 한 가지 절차나 문제를 기록합니다. 실제 결과와 검증 범위를 확인하고 `draft = false`로 바꿉니다.
2. 홈은 `featured = true`인 최신 프로젝트 두 개와 최근 노트 세 편을 보여 줍니다. 대표 프로젝트가 없으면 최신 한 편을 씁니다. Tour는 `tour = true`인 프로젝트를 우선하고 추천 노트 한 편과 최신 노트를 중복 없이 고릅니다.
3. 글을 보강할 때 공개된 PDF, 미리보기, 결과 JSON이 글과 여전히 일치하는지 확인합니다. 이 세 자료는 정적 파일입니다.
4. Velog 글은 [초안 틀](docs/templates/velog-story.md)을 참고해 기술 원문에서 별도로 각색합니다. `stories/`와 `draft = true` 파일도 공개 저장소에 커밋하면 누구나 읽을 수 있습니다. 개인 정보, 토큰, 실제 장비 주소를 제외합니다.

```sh
python3 scripts/export-velog.py stories/git-backup-restore.md \
  --article-url https://helloalcedo.github.io/homelab-notes/notes/git-backup-restore/ \
  --output /tmp/git-backup-restore.velog.md
```

변환기는 front matter를 제거하고 로컬 자료 링크를 공개 주소로 바꿉니다. Velog 게시와 원문 편집은 별도 작업입니다.

## GitHub Pages 배포

[실행 이력](https://github.com/helloalcedo/homelab-notes/actions/workflows/pages.yml)에서 각 변경의 빌드·배포 상태를 볼 수 있습니다. [Pages 워크플로](.github/workflows/pages.yml)는 Hugo 릴리스 파일의 SHA-256을 확인한 뒤 Pages의 실제 주소로 `scripts/check.sh`를 실행합니다. 풀 리퀘스트에서는 검사만 진행합니다. `main`에 푸시하거나 `main`에서 수동 실행하면 검사를 마친 산출물을 별도 작업에서 배포합니다.

빌드에는 `contents: read`만 부여합니다. 배포 작업에만 `pages: write`와 `id-token: write`를 부여합니다. 배포가 실패하면 Actions의 **Build and verify site** 로그에서 첫 오류를 확인합니다.

다른 저장소에서 운영하려면 `hugo.toml`의 `baseURL`, `title`, `params`와 글에 고정된 URL을 확인하고 **Settings → Pages → Build and deployment → Source**에서 **GitHub Actions**를 선택합니다.
