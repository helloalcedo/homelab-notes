+++
title = "503 오류에도 읽던 위치 지키기"
date = 2026-12-30
summary = "다음 글을 열 수 없을 때 주소와 본문, 스크롤 위치가 함께 유지되는지 503 응답으로 시험했습니다."
cardSummary = "열 번 눌러도 요청은 한 번만 보내고, 실패해도 같은 줄에 머무는 방법"
tourTitle = "503 오류와 읽던 위치"
tourSummary = "다음 글을 열지 못해도 위치를 지킵니다."
category = "Reliability"
tags = ["javascript", "playwright", "http"]
topics = ["reliability", "testing"]
featured = true
draft = false
repository = "https://github.com/helloalcedo/homelab-notes/blob/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d/assets/js/article-reader.js#L157-L211"
+++

## 주소는 언제 바꿀까? {#decision}

첫 번째 글의 중간에서 다음 글을 눌렀다고 가정합니다. 주소부터 바꾼 뒤 서버가 `503 Service Unavailable`을 반환하면 화면에는 이전 글이, 주소창에는 다음 글이 남을 수 있습니다. 이 상태에서 새로고침을 하면 읽던 문단을 잃습니다.

노트의 페이지 전환은 **다음 본문을 읽을 수 있을 때까지 현재 글을 유지**합니다. 기다리는 동안에는 요청을 취소할 수 있고, 실패한 뒤에도 원래 문단을 읽을 수 있습니다.

## 연속 클릭과 늦은 응답 다루기 {#order}

- **같은 글을 다시 누르면** 진행 중인 요청의 주소와 비교합니다. 같은 주소면 기존 요청 하나만 기다립니다.
- **다른 글을 선택하면** 이전 요청을 `AbortController`로 취소합니다. 취소 직전에 응답이 도착했더라도 요청 순번이 바뀌었다면 화면에 반영하지 않습니다.
- **응답이 오면** [상태 코드와 최종 주소, 콘텐츠 형식](https://github.com/helloalcedo/homelab-notes/blob/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d/assets/js/resource.js)을 확인합니다. HTML 안의 본문과 제목, 목록 링크까지 찾은 다음에만 다음 글로 전환합니다.

브라우저는 요청을 시작한 뒤 6초 안에 응답 본문을 모두 받지 못하면 요청을 취소합니다. 서버 오류와 시간 초과, 잘못된 파일 형식은 서로 다른 안내를 보여 줍니다. 실패하면 ‘다시 시도’와 ‘일반 링크로 열기’ 중 선택할 수 있습니다.

## 오류를 직접 돌려준 결과 {#test}

2026년 12월 30일 Linux, Hugo 0.166.0, Playwright 1.62.0, Chromium 156 환경에서 [회귀 테스트](https://github.com/helloalcedo/homelab-notes/blob/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d/scripts/tests/browser_harden.py#L86-L115)를 실행했습니다. 너비 390px, 높이 844px의 브라우저에서 다음 요청만 가로채 `503`을 반환했습니다.

1. [Git 복원 노트]({{< relref "/notes/git-backup-restore" >}})를 열고 본문을 544px 내렸습니다.
2. 같은 이동 링크에 클릭 이벤트를 연속 10번 보냈습니다. 브라우저가 보낸 해당 요청은 **한 번**이었습니다.
3. 오류 안내가 뜬 뒤에도 주소가 그대로였고 본문의 `scrollTop`은 **544px**였습니다.
4. 가로채기를 해제하고 ‘다시 시도’를 눌렀습니다. 다음 글을 읽을 수 있었고, 뒤로 가면 이전 주소의 544px 위치로 돌아왔습니다.

## 다시 검사하려면 {#replay}

해당 커밋의 소스와 Hugo, Python용 Playwright, Chromium이 있는 Linux 환경에서 실행합니다. 테스트가 임시 폴더에 사이트를 빌드하고 로컬 서버를 엽니다.

```bash
python3 scripts/tests/browser_harden.py
```

`check_reader passed`가 출력되면 위의 주소와 요청 횟수, 위치 검사가 모두 통과한 것입니다. 서버가 실제로 중단된 상황이나 서로 다른 기기에서의 위치 동기화는 시험하지 않았습니다. 동작 줄이기나 JavaScript 비활성화로 일반 페이지 이동을 쓰는 경우에는 브라우저가 이동과 복원을 담당합니다.
