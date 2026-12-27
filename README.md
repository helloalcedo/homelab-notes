# Homelab Notes

[사이트 보기](https://helloalcedo.github.io/homelab-notes/) · [Velog](https://velog.io/@alcedo)

홈랩과 보안 실습을 기술 포트폴리오로 정리하는 Hugo 사이트입니다. 검증된 기술 글과 프로젝트는 이 사이트에, 편하게 읽는 이야기는 [Velog @alcedo](https://velog.io/@alcedo)에 올립니다. GitHub 저장소에는 글에서 참조하는 설정, 코드, 재현 절차를 함께 남깁니다.

홈의 첫 화면은 검은 배경 위에 흰 입자로 물총새, 수면, `Alcedo`, `HOMELAB NOTES`, `MENU`만 그립니다. 마우스를 움직이면 지나간 자리를 따라 입자가 흩어졌다가 제자리로 돌아옵니다. 화면을 누르면 파문이 퍼집니다. 메뉴를 열면 제목을 이루던 입자가 링크로 모입니다.

아래로 스크롤하면 [대표 프로젝트와 최근 노트 세 편](https://helloalcedo.github.io/homelab-notes/#reading)을 읽을 수 있습니다. 깃털, 영문 표제, 글 번호, 화살표와 구분선도 마우스에 반응하는 흰 입자로 그립니다. 제목, 요약, 날짜는 선택하고 복사할 수 있습니다. 글을 여는 링크와 맨 위로 가는 링크에 물총새의 푸른색을 씁니다.

- **Projects**와 **Notes**에서 글 목록으로 바로 이동합니다. 기존 글의 주소는 그대로입니다.
- **Tour**에서 [여섯 장면](https://helloalcedo.github.io/homelab-notes/tour/#lab)을 둘러봅니다. 예전 홈의 `#lab`, `#work`, `#notes` 같은 링크도 해당 장면으로 연결됩니다.
- **About**, **Search**, GitHub, Velog도 메뉴에 모았습니다. 홈에서는 `/`, `Ctrl+K`, `⌘K`로 검색을 열고 `Esc`로 메뉴를 닫습니다.

홈 화면은 동작 줄이기 설정을 따릅니다. WebGL을 쓸 수 없어도 Canvas 2D에서 입자가 마우스에 반응합니다. 손가락으로 쓸어 올릴 때는 페이지가 그대로 스크롤됩니다. JavaScript를 꺼도 메뉴와 글 링크가 작동합니다. 구현은 [디자인 기준](docs/design.md)과 [입자 자료 출처](docs/particle-provenance.md)에 정리했습니다.

## 글의 역할

- `content/projects/`: 문제, 선택 근거, 구현, 검증 결과와 한계를 담은 대표 프로젝트
- `content/notes/`: 명령어, 개념, 장애 해결처럼 다시 찾을 기술 노트
- `stories/`: Velog에 직접 게시하기 전 보관하는 개그톤 초안. GitHub Pages에는 표시되지 않습니다.
- `static/`: 공개 이미지와 다운로드 파일. 비밀번호, 토큰, 공인 IP, 내부 호스트 이름처럼 노출하면 안 되는 정보는 넣지 않습니다.

이 저장소는 공개되어 있으므로 초안도 GitHub에서는 읽을 수 있습니다. `draft = true`는 비공개 저장 기능이 아닙니다.

## 처음 설정할 항목

`hugo.toml`에서 다음 값을 확인합니다.

- `baseURL`: 기본값은 `https://helloalcedo.github.io/homelab-notes/`
- `title`: 사이트 이름인 `Homelab Notes`
- `params.author`: `Alcedo`
- `params.velogURL`: `https://velog.io/@alcedo`

저장소 이름이나 개인 도메인을 바꾸면 `baseURL`도 함께 바꿉니다. GitHub Actions 배포에서는 Pages가 알려주는 실제 주소를 빌드에 전달하므로 사용자/프로젝트 Pages의 하위 경로를 모두 지원합니다.

## 로컬에서 쓰기

[Hugo 0.166.0](https://github.com/gohugoio/hugo/releases/tag/v0.166.0)과 Python 3을 준비합니다. 이 사이트는 Hugo extended 기능이나 Node.js 패키지를 요구하지 않습니다.

```sh
make serve
```

초안까지 포함한 미리보기가 열립니다. 새 글은 영문 소문자 슬러그로 만듭니다.

```sh
make new-note SLUG=proxmox-backup-check
make new-project SLUG=homelab-network-segmentation
```

생성된 `content/.../index.md`의 `draft = true`를 유지한 채 작성하고, 공개할 준비가 끝나면 `draft = false`로 바꿉니다. 스크린샷은 계정, 도메인, IP, 토큰, QR 코드가 보이지 않는지 먼저 확인합니다.

## Tour에서 보여 줄 글 고르기

프로젝트와 노트 모두 글 상단에 `featured = true`를 지정할 수 있습니다. 지정한 글이 여러 개라면 가장 최근 글을 고릅니다.

- 프로젝트 카드는 대표 글 하나를 보여 줍니다. `result`에 확인한 결과를 한 문장으로 적으면 카드에 표시됩니다. 지정한 대표 글이 없으면 최신 프로젝트를, 결과가 비어 있으면 기존 요약을 사용합니다.
- 노트 두 장에는 추천 글을 먼저 놓고, 나머지를 최신순으로 채웁니다. 추천 글과 최신 글이 겹쳐도 같은 노트가 두 번 나오지 않습니다. 짧은 카드 설명은 `cardSummary`에 적습니다.
- 발행 장면은 대표 프로젝트의 원문과 `repository`를 연결합니다. 실제 게시한 글의 `storyURL`이 없으면 Velog 프로필로 연결합니다.

노트 목록의 태그는 노트만 찾습니다. 예를 들어 `/tags/hugo/#notes`는 Hugo 노트를, `/tags/hugo/`는 해당 주제의 전체 기록을 보여 줍니다. 검색 페이지는 주소의 `q` 값으로 결과를 복원합니다. 검색창의 한영 동의어는 `assets/js/search.js`에서 관리합니다.

## 빌드 검증

```sh
make check
```

검증은 임시 디렉터리에 프로덕션 사이트를 만들고 다음 항목을 확인합니다.

- `/homelab-notes/` 같은 하위 경로에서 내부 링크와 이미지/CSS 파일이 실제로 존재하는지
- 모든 HTML 페이지에 제목과 자기 자신을 가리키는 canonical URL이 있는지
- sitemap URL이 생성 결과와 일치하는지
- `draft = true` 글이 결과물에 포함되지 않았는지
- 홈, Tour, 소개, 프로젝트, 노트, 검색 페이지가 생성됐는지
- 홈 메뉴와 글 링크가 하위 경로에 맞는지, 대표 프로젝트와 최근 노트가 순서대로 표시되는지
- Tour 전용 장면과 스크립트를 홈에서 불러오지 않는지
- 임시 예시 글을 추가했을 때 대표 프로젝트와 추천·최신 노트가 올바르게 선정되는지

Hugo가 다른 위치에 있다면 `HUGO_BIN=/path/to/hugo make check`처럼 지정할 수 있습니다.

입자의 움직임과 복원, 검색어 매칭과 발췌문 검사는 Node.js 22.7 이상에서 `node --test scripts/tests/*.mjs`로 별도 실행할 수 있습니다. 패키지 설치는 필요 없습니다.

## Velog 초안 만들기

먼저 완성한 Hugo 원문을 바탕으로 [글 틀](docs/templates/velog-story.md)을 참고해 `stories/<같은-slug>.md`에 별도 이야기를 작성합니다. 아래 도구는 파일 형식과 링크만 변환합니다. 글을 각색하거나 Velog에 로그인·게시하지 않습니다.

```sh
python3 scripts/export-velog.py stories/proxmox-backup-check.md \
  --article-url https://helloalcedo.github.io/homelab-notes/notes/proxmox-backup-check/ \
  --output /tmp/proxmox-backup-check.velog.md
```

TOML 또는 YAML front matter를 제거하고, 페이지 번들에 상대 경로로 넣은 이미지·PDF·동영상 링크를 `hugo.toml`의 `baseURL`을 사용한 절대 URL로 바꿉니다. `stories/`처럼 Hugo의 `content/` 밖에 있는 파일이 상대 이미지를 사용한다면 공개될 위치를 명시합니다.

```sh
python3 scripts/export-velog.py stories/backup-disaster.md \
  --article-url https://helloalcedo.github.io/homelab-notes/notes/proxmox-backup-check/ \
  --output /tmp/backup-disaster.velog.md
```

변환된 초안을 읽고 비밀정보와 링크를 다시 확인한 뒤 Velog 편집기에 직접 붙여 넣습니다.

## GitHub Pages 배포

저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 한 번 설정합니다. 이후 동작은 다음과 같습니다.

- pull request: 사이트 빌드와 전체 링크 검증만 실행
- `main` push: 같은 검증을 통과한 결과만 GitHub Pages에 배포
- 수동 실행: `main`의 Actions 화면에서 필요할 때 재배포

워크플로는 Hugo 릴리스 파일의 SHA-256을 확인하고, 빌드 작업에는 `contents: read`, 배포 작업에만 `pages: write`와 `id-token: write` 권한을 사용합니다. 배포가 실패하면 Actions의 `Build and deploy Hugo site` 실행에서 먼저 `Build and verify site` 단계를 확인합니다.
