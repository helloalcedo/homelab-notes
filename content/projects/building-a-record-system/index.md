+++
title = "홈랩 노트 배포 자동화"
date = 2026-09-24
lastmod = 2026-12-30
summary = "Hugo가 만든 페이지와 검색 색인, 스크립트를 검사합니다. 하나라도 맞지 않으면 GitHub Actions가 배포를 중단합니다."
tags = ["hugo", "github", "python", "ci-cd"]
topics = ["automation", "publishing"]
category = "Delivery"
draft = false
featured = true
tour = true
tourResult = "차단한 오류 1종 → 4종"
homeIntro = ["같은 빌드에 네 가지 오류를 하나씩 넣었습니다. 검색 색인과 파일 검사를 보강해 기존에 놓치던 세 가지도 잡아냈습니다."]
result = "오류 네 가지 중 기존 검사는 한 가지를, 새 검사는 네 가지 모두를 차단했습니다."
stack = ["Hugo", "Python", "GitHub Actions"]
role = "개인 프로젝트"
period = "2026.09–12"
repository = "https://github.com/helloalcedo/homelab-notes/blob/705df761ec068560a6286942f4995733c6ff1f3d/scripts/verify-site.py"
experiment = "release"
replay = "https://github.com/helloalcedo/homelab-notes/blob/705df761ec068560a6286942f4995733c6ff1f3d/scripts/release_drill.py"
+++

## 빌드는 성공했는데 검색이 안 된다면 {#1-문제}

이 사이트를 빌드한 뒤 복사본에서 검색 색인 `index.json`만 지웠습니다. 기존 검사는 통과했습니다. 글 주소로 바로 들어가면 본문을 읽을 수 있지만, 검색창은 색인을 가져올 수 없는 상태였습니다.

검색 색인의 경로는 HTML의 `href`나 `src` 대신 `data-search-index`에 들어 있습니다. **기존 검사는 브라우저가 나중에 읽는 경로를 놓쳤습니다.** 검사 범위를 글에서 참조하는 파일과 검색 결과로 넓혔습니다.

## 별도 서버 없이 배포하는 구조 {#2-설계-기준}

대부분의 방문자는 기록을 읽거나 공유합니다. 글을 편집하는 시점과 방문자가 요청하는 시점을 분리할 수 있어, 서버와 데이터베이스를 계속 운영하는 대신 Hugo로 HTML과 검색 색인을 미리 만듭니다. 글을 바꿀 때마다 사이트를 다시 빌드하는 비용은 감수했습니다.

1. **빌드.** Git에서 원문과 설정을 함께 가져옵니다. GitHub Pages가 알려 준 기본 주소로 Hugo를 실행해 `/homelab-notes/` 하위 경로를 반영합니다.
2. **검사.** [검사 스크립트](https://github.com/helloalcedo/homelab-notes/blob/705df761ec068560a6286942f4995733c6ff1f3d/scripts/check.sh)가 테스트와 빌드를 실행한 후 실제 출력 폴더를 검사합니다. 경고나 오류가 나면 다음 단계로 넘어가지 않습니다.
3. **배포.** [GitHub Actions 설정](https://github.com/helloalcedo/homelab-notes/blob/705df761ec068560a6286942f4995733c6ff1f3d/.github/workflows/pages.yml)에서 빌드 작업은 저장소 읽기 권한만 갖습니다. `main`의 빌드가 통과하면 별도 작업이 검사를 마친 산출물을 Pages에 게시합니다. 풀 리퀘스트에서는 배포하지 않습니다.

[GitHub Actions 실행 이력](https://github.com/helloalcedo/homelab-notes/actions/workflows/pages.yml)에서 변경마다 빌드와 배포가 성공했는지 확인할 수 있습니다.

## 파일이 있어도 다시 확인할 것 {#3-산출물-구조}

**검색.** 색인이 올바른 JSON인지 읽고, 프로젝트와 노트에서 실제로 발행한 주소 집합과 비교합니다. 검색 결과가 없는 글을 가리키거나 같은 주소가 두 번 나오거나 글이 하나라도 빠지면 실패합니다.

**스크립트와 스타일.** Hugo는 빌드할 때 각 파일의 SHA-256 값을 HTML의 `integrity` 속성에 기록합니다. 파일 내용이 바뀌면 브라우저가 로드를 거부할 수 있습니다. 배포 직전 파일을 다시 읽어 이 값과 비교합니다. 여러 페이지가 공유하는 파일은 한 번만 계산합니다.

## 같은 빌드에서 검사 전후 비교 {#results}

2026년 12월 30일 [커밋 `3d8a1a0`](https://github.com/helloalcedo/homelab-notes/tree/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d)을 빌드했습니다. HTML 22개가 있는 임시 폴더에서 조건 하나를 바꿀 때마다 이전 검사기와 새 검사기를 실행하고 원래 상태로 복원했습니다.

{{< experiment >}}

여기서 ‘차단’은 검사기가 해당 원인을 출력하고 종료 코드 `1`을 반환했다는 뜻입니다. 실제 운영 사이트에 오류를 배포하지 않았습니다. 네 조건으로 전체 결함의 탐지율을 추정할 수도 없습니다.

## 같은 실험 실행하기 {#5-검증-상태와-남은-과제}

Linux, Hugo 0.166.0, Python 3.12.14, Git 2.56.1을 사용했습니다. 새 폴더에 전체 이력을 받아 아래 명령을 실행합니다.

```bash
git clone https://github.com/helloalcedo/homelab-notes.git release-demo
cd release-demo
git switch --detach 705df761ec068560a6286942f4995733c6ff1f3d
python3 scripts/release_drill.py
```

정상본은 두 검사에서 모두 `pass`입니다. 네 오류는 개선 후 모두 `block`이어야 합니다. 실험 스크립트는 검사기가 예상한 원인을 보고했는지도 확인합니다. 비정상 종료 자체를 성공으로 세지 않습니다.

## 배포 뒤에도 글을 읽을 수 있게 {#4-인터랙티브-입구와-정적-기록}

빌드 검사는 방문자의 네트워크나 그래픽 장치까지 확인할 수 없습니다. [홈]({{< relref "/" >}})과 [여섯 장면의 Tour]({{< relref "/tour" >}}#intro)는 WebGL을 쓸 수 없으면 Canvas 2D로 전환합니다. JavaScript를 끄면 HTML 링크로 글을 열 수 있습니다. 작은 화면에서 새의 윤곽을 유지하는 방법은 [입자 밀도 실험]({{< relref "/notes/mobile-particles" >}})에 정리했습니다.

검색 색인을 불러오지 못하면 [전체 글 목록]({{< relref "/search" >}})을 남깁니다. 노트를 넘기다 오류가 나면 [현재 주소와 읽던 위치를 유지합니다]({{< relref "/notes/reader-retry" >}}).

## 배포를 되돌려야 할 때 {#6-변경-전-버전을-다시-열-수-있는가}

배포 전에 검사가 실패하면 오류를 고친 뒤 `make check`를 다시 실행합니다. 배포가 끝난 뒤 문제가 확인되면 원인이 된 변경을 되돌리는 커밋을 만들고 같은 검사를 통과시켜 다시 배포하는 순서입니다.

2026년 12월 27일에는 [이전 버전 파일 195개를 수동으로 대조]({{< relref "/notes/git-backup-restore" >}})했습니다. 이후 [Git 백업 복원 검사기]({{< relref "/projects/restore-check" >}})로 다른 커밋을 검사했습니다. 공개 서비스를 과거 버전으로 바꾸는 실험은 하지 않았습니다.

[이전 설계와 화면 검증 기록](https://github.com/helloalcedo/homelab-notes/blob/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d/content/projects/building-a-record-system/index.md)에는 정적 문서와 입자 애니메이션을 나눈 과정도 남아 있습니다.
