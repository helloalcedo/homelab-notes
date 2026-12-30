+++
title = "About"
date = 2026-09-24
lastmod = 2026-12-30
summary = "Alcedo의 개인 프로젝트와 작업 방식, 코드와 재현 자료"
category = "about"
draft = false
+++

지금 보고 계신 사이트가 제 실험 환경입니다. 홈랩과 서버 운영을 공부하며, 작은 변경 하나가 복구와 배포에 미치는 영향을 직접 확인할 수 있도록 만들었습니다.

## 원본이 없어도 복구할 수 있을까?

처음에는 백업한 파일을 원본 폴더와 비교했습니다. 원본을 잃었을 때도 쓸 수 있도록 [Git 백업 복원 검사기]({{< relref "/projects/restore-check" >}})에서는 별도로 적어 둔 커밋 ID를 기준으로 삼았습니다.

## 검사가 놓치는 오류는 뭘까?

정상 빌드에서 검색 색인만 지웠는데 배포 검사가 통과했습니다. [검사 방식을 바꾼 뒤]({{< relref "/projects/building-a-record-system" >}}#results) 같은 조건에서 배포가 차단되는지 다시 확인했습니다.

## 작업 범위와 공개 자료

개인 프로젝트로 운영합니다. Python과 Git으로 검사 도구를 만들고 GitHub Actions로 배포합니다. 글과 화면은 Hugo, JavaScript, WebGL로 구성했습니다. 코드 작성과 테스트에 AI 코딩 도구를 활용했습니다.

[저장소의 실행 안내](https://github.com/helloalcedo/homelab-notes#실험-재현)에서 두 실험을 다시 실행할 수 있습니다. 코드에 관한 질문은 [GitHub Issues](https://github.com/helloalcedo/homelab-notes/issues)에서 남겨 주세요.
