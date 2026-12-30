+++
title = "Git 백업 복원 검사기"
date = 2026-12-30
summary = "Git 번들을 빈 폴더에 복원하고, 백업 당시의 커밋과 ZIP에 담긴 파일을 대조하는 Python 도구입니다."
tags = ["git", "backup", "python", "recovery"]
topics = ["homelab", "backup"]
category = "Recovery"
draft = false
featured = true
homeIntro = ["Git에서 복원한 파일 223개를 ZIP과 대조했습니다. 파일 누락과 추가, 1바이트 변경, 버전 불일치를 구분했습니다."]
result = "파일 223개가 일치했습니다. 사본에 넣은 오류 4종도 구분했습니다."
stack = ["Python", "Git", "Linux"]
role = "개인 프로젝트"
period = "2026.12"
repository = "https://github.com/helloalcedo/homelab-notes/blob/dad753be486c320a94ecf2fe53c060614e66bf71/scripts/restore_check.py"
experiment = "restore"
replay = "https://github.com/helloalcedo/homelab-notes/blob/dad753be486c320a94ecf2fe53c060614e66bf71/scripts/restore_drill.py"
+++

## ZIP을 열 수 있으면 복원에 성공한 걸까? {#problem}

`hugo.toml`의 첫 바이트를 바꾼 뒤 다시 압축했습니다. 파일 이름도 크기도 그대로였고, ZIP도 정상적으로 열렸습니다. 압축할 때 새 내용으로 오류 검사값(CRC)을 다시 계산하기 때문입니다.

[처음 진행한 수동 복원]({{< relref "/notes/git-backup-restore" >}})에서는 원본 폴더를 옆에 두고 비교할 수 있었습니다. 원본 디스크를 잃으면 그 방법을 쓸 수 없습니다. 그래서 **백업과 별도로 기록한 커밋 ID**를 검사 기준으로 삼았습니다.

## 버전과 파일을 따로 검사하는 이유 {#design}

1. **이력 복원.** 임시 폴더에서 번들을 독립된 저장소로 복제합니다. `git fsck --full`로 Git 객체와 연결 관계를 확인합니다.
2. **버전 확인.** 복원된 `HEAD`와 따로 보관한 커밋 ID를 비교합니다. 정상적인 번들이어도 버전이 다르면 여기서 멈춥니다.
3. **파일 대조.** `git ls-files --stage -z`로 추적 파일을 읽습니다. ZIP에 같은 경로가 중복되거나 빠지거나 추가됐는지 먼저 봅니다. 파일 크기가 같으면 내용을 64 KiB씩 끝까지 대조합니다.

파일을 통째로 메모리에 올리지 않고, ZIP도 디스크에 풀지 않습니다. 경로 목록과 ZIP의 목차는 메모리에 유지합니다. 차이가 여러 개 있으면 첫 번째 원인을 반환하므로 수정 후 다시 검사해야 합니다.

## 정상본과 네 가지 오류 {#results}

[커밋 `3d8a1a0`](https://github.com/helloalcedo/homelab-notes/tree/3d8a1a06fb8525102a68d4ff61d3c93c1b78ce6d)으로 만든 정상본에서 조건을 한 번에 하나씩 바꿨습니다. 각 행을 열면 바꾼 내용과 실제 판정 값을 볼 수 있습니다.

{{< experiment >}}

## 복제는 됐는데 HEAD가 없었다 {#branch}

별도 백업에서 `git clone`이 성공한 뒤 `git rev-parse HEAD`가 실패했습니다. 번들 안에는 브랜치 하나만 있었고, 새 저장소가 기본으로 열 브랜치를 가리키는 `HEAD`가 없었습니다.

검사기는 이제 `git bundle list-heads`로 참조를 먼저 읽습니다. `HEAD`가 없고 브랜치가 하나면 그 이름을 `--branch`에 넘깁니다. 두 개 이상이면 `ambiguous-reference`를 반환합니다. [두 경우를 구분하는 회귀 테스트](https://github.com/helloalcedo/homelab-notes/blob/dad753be486c320a94ecf2fe53c060614e66bf71/scripts/tests/test_restore.py)도 추가했습니다.

## 같은 실험 실행하기 {#replay}

2026년 12월 30일 Linux에서 Git 2.56.1과 Python 3.12.14로 실행했습니다. 아래 명령은 새 폴더에 공개 저장소 전체를 받습니다. 실험 중에는 임시 디렉터리 안에서만 백업을 만듭니다.

```bash
git clone https://github.com/helloalcedo/homelab-notes.git recovery-demo
cd recovery-demo
git switch --detach dad753be486c320a94ecf2fe53c060614e66bf71
python3 scripts/restore_drill.py
```

다섯 조건의 `expected`와 `result`가 각각 같으면 실험은 종료 코드 `0`으로 끝납니다. **실제 백업 한 쌍**에 도구를 쓰려면 신뢰할 수 있는 파일과 따로 기록해 둔 전체 커밋 ID를 지정합니다.

```bash
python3 scripts/restore_check.py site.bundle site.zip \
  --commit "$EXPECTED_COMMIT"
```

단일 검사의 종료 코드는 일치하면 `0`, 불일치하거나 지원하지 않는 입력이면 `1`, 실행을 마칠 수 없으면 `2`입니다. 실패한 경우 기존 사본은 보존하고 다른 백업을 새 폴더에서 검사합니다.

## 어디까지 복구할 수 있나 {#limits}

UTF-8 경로를 쓰는 일반 파일의 목록과 내용을 확인합니다. 심볼릭 링크와 서브모듈은 지원하지 않습니다. 파일 권한의 동일성, Git에 없는 데이터, GitHub Pages 설정과 실제 서비스 복구 시간도 검증 범위 밖입니다.

검사를 통과한 소스가 제대로 배포되는지는 [배포 전 검사]({{< relref "/projects/building-a-record-system" >}}#results)에서 따로 확인합니다.
