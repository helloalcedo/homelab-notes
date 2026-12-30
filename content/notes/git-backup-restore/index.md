+++
title = "Git 백업을 복원해 확인하기"
date = 2026-12-27
lastmod = 2026-12-30
summary = "Git 번들 복원본과 ZIP의 파일 195개를 원본과 대조한 과정"
cardSummary = "커밋과 파일이 원본과 같은지 확인하는 명령어"
tags = ["git", "backup"]
topics = ["homelab", "backup"]
category = "Backup"
draft = false
+++

## 1. 복원에 성공했다는 기준

[홈랩 기록 시스템]({{< relref "/projects/building-a-record-system" >}})을 수정하기 전에 두 가지를 시험했습니다. Git 번들로는 네트워크 없이 이전 커밋을 열 수 있는지, ZIP으로는 같은 소스 파일을 꺼낼 수 있는지 확인했습니다.

2026년 12월 27일 Linux와 Git 2.56.1 환경에서 [커밋 `9a7c90f`](https://github.com/helloalcedo/homelab-notes/commit/9a7c90f97cf652121cef43ca74dd47eece408400)를 기준으로 삼았습니다. 모든 추적 파일의 내용과 복원한 저장소의 커밋이 일치해야 성공으로 정했습니다.

## 2. 이력과 소스 파일을 따로 보관하기

Git 번들에는 선택한 브랜치에서 도달할 수 있는 커밋 이력을 넣었습니다. 바로 열어 볼 수 있는 소스는 ZIP으로도 저장했습니다. 변경 전 커밋에는 GitHub 백업 태그를 남겼습니다.

아래는 같은 검사를 다른 작업 폴더에서 재현할 수 있게 정리한 예시입니다. Git 저장소 최상위에서 일반 브랜치를 체크아웃하고 시작합니다. `git status --short`에 작업 중인 파일이 나온다면 먼저 별도로 보관합니다. 두 형식 모두 커밋한 내용만 담습니다.

```bash
set -eu
test -z "$(git status --porcelain)"
branch=$(git symbolic-ref --short HEAD)
backup=$(mktemp -d ../homelab-backup.XXXXXXXX)
git rev-parse HEAD > "$backup/commit.txt"
git bundle create "$backup/site.bundle" "refs/heads/$branch" HEAD
git archive --format=zip --prefix=homelab-notes/ \
  --output="$backup/site.zip" HEAD
printf '백업 위치 %s\n' "$backup"
```

## 3. 새 폴더에서 복원하고 대조하기

같은 셸에서 이어서 실행합니다. 원본 디렉터리는 그대로 두고 번들에서 새 저장소를 만듭니다.

```bash
git bundle verify "$backup/site.bundle"
git clone --branch "$branch" "$backup/site.bundle" "$backup/restored"
git -C "$backup/restored" fsck --full
test "$(git -C "$backup/restored" rev-parse HEAD)" = "$(cat "$backup/commit.txt")"
```

마지막으로 원본의 추적 파일 목록을 기준으로 ZIP과 복원본을 확인합니다. 이 예시는 일반 파일로 구성된 저장소와 Python 3을 사용합니다.

```bash
python3 - "$backup" <<'PY'
from pathlib import Path
import subprocess, sys, zipfile

backup = Path(sys.argv[1])
names = subprocess.check_output(["git", "ls-files", "-z"])
files = names.decode().rstrip("\0").split("\0")
with zipfile.ZipFile(backup / "site.zip") as archive:
    for name in files:
        original = Path(name).read_bytes()
        zipped = archive.read("homelab-notes/" + name)
        restored = (backup / "restored" / name).read_bytes()
        if not original == zipped == restored:
            raise SystemExit(f"불일치 {name}")
print(f"{len(files)}개 파일 일치")
PY
```

검사 결과, 복원한 커밋은 `9a7c90f`였고 추적 파일 **195개**가 모두 일치했습니다. 이후 추가한 글과 파일은 이 수치에 포함되지 않습니다.

## 4. 어디까지 되돌릴 수 있나

복원본은 독립된 작업 디렉터리입니다. 여기서 이전 소스를 읽고 필요한 변경만 별도 브랜치로 옮길 수 있습니다. 이 검사에서는 공개 사이트를 과거 버전으로 다시 배포하지 않았습니다.

로컬에서 무시한 파일, GitHub Pages 설정과 배포용 비밀 값은 이 백업의 범위 밖입니다. 같은 디스크의 사본은 디스크 장애에 함께 영향을 받으므로 장기 보관용 사본은 별도 저장소에도 보관합니다. 번들을 공유하기 전에는 과거 커밋까지 공개해도 되는지 확인합니다.

**2026년 12월 30일 추가** · 원본 폴더가 없어도 실행할 수 있도록 [Git 백업 복원 검사기]({{< relref "/projects/restore-check" >}})를 만들었습니다. 다른 커밋의 파일 223개를 대조하고 오류 네 가지를 구분했습니다. 이 글의 파일 195개는 처음 수동으로 확인한 기록입니다.
