+++
title = "휴대폰에서도 선명한 입자 물총새"
date = 2026-12-30
summary = "작은 화면에서 눈과 부리가 뭉개지던 문제를 화면 배율에 따라 입자 수와 크기를 바꿔 해결한 과정입니다."
cardSummary = "화면 배율을 바꿔 가며 물총새의 눈을 네 배로 확대해 봅니다."
tourTitle = "모바일 입자 밀도"
tourSummary = "눈 주변을 4배로 확대해 비교합니다."
category = "Rendering"
tags = ["webgl", "canvas", "javascript"]
topics = ["graphics", "performance"]
draft = false
repository = "https://github.com/helloalcedo/homelab-notes/blob/d527850fe3f4afde0a993252eb9a4ff38faca80e/assets/js/landing/cloud.js"
+++

## 눈 주변을 확대해 보면 {#study}

[첫 화면]({{< relref "/" >}})의 물총새는 흰 점으로 그립니다. 큰 화면에서는 깃털이 잘 보였지만 휴대폰에서는 눈과 부리의 경계가 흐려졌습니다. 작은 그림 안에 점을 더 정확히 놓으려면 화면을 구성하는 물리 픽셀 수부터 알아야 합니다.

{{< density-study >}}

가로 390px, 세로 844px로 고정하고 픽셀 비율만 바꿨습니다. 홈의 [표본 생성 코드](https://github.com/helloalcedo/homelab-notes/blob/d527850fe3f4afde0a993252eb9a4ff38faca80e/assets/js/landing/cloud.js#L42-L105)를 사용하되, 점을 비교하기 쉽도록 날갯짓과 주변에 흩날리는 점을 빼고 Canvas 2D로 그립니다. 스크립트나 원본 그림을 불러오지 못하면 같은 코드로 그린 2배 화면을 보여 줍니다.

## 크기와 밀도를 함께 바꾸기 {#density}

기기 픽셀 비율(DPR)이 2라면 CSS에서 가로세로 1px인 영역은 실제 화면의 2×2픽셀에 대응합니다. 1배와 똑같은 점을 크게 그리면 눈 가장자리의 작은 빈틈이 메워집니다.

짧은 변이 540px 이하인 화면에서는 **새가 차지하는 면적에 배율의 제곱을 곱해 표본 수를 정합니다.** 점 크기는 표본 수의 제곱근에 반비례하도록 줄였습니다. 그림에서 어두운 곳은 비워 두고, 눈의 검은 영역과 작은 반사광 두 개는 별도로 계산합니다.

- **1배**에서 깃털과 몸통 표본은 19,301개입니다.
- **2배**에서는 77,205개입니다. 점 사이를 더 촘촘히 채우면서 점 하나의 지름은 약 절반으로 줄어듭니다.
- **3배**에서는 최대치인 128,000개를 씁니다. 계산량과 메모리 사용량이 계속 커지지 않도록 상한을 두었습니다.

이 값은 새의 형태를 만들기 전에 뽑는 표본 수입니다. 눈 주변을 비우고 반사광과 깃털 끝의 점을 더하므로 렌더러가 최종적으로 그리는 점 개수와 차이가 있습니다.

## 마우스가 지난 자리만 움직이기 {#scatter}

마우스가 빠르게 움직이면 두 이벤트 사이에서 가는 획을 통째로 건너뛸 수 있습니다. [입자 계산](https://github.com/helloalcedo/homelab-notes/blob/d527850fe3f4afde0a993252eb9a4ff38faca80e/assets/js/landing/scatter.js)은 직전 좌표와 현재 좌표를 잇는 선분까지의 거리를 구합니다. 그 선분 가까이에 있는 점에만 바깥 방향으로 속도를 더합니다.

영향을 받은 점들은 감쇠 스프링을 따라 제자리로 돌아갑니다. 원래 좌표는 그대로 두고 이동량과 속도를 따로 보관합니다. 동작 줄이기 설정에서는 이 반응을 끄고, 터치로 화면을 쓸 때는 브라우저가 스크롤을 처리합니다.

## 계산을 다시 확인하려면 {#verify}

2026년 12월 30일 Linux와 Node.js 24.22.3에서 아래 검사를 실행했습니다. [표본 수 테스트](https://github.com/helloalcedo/homelab-notes/blob/d527850fe3f4afde0a993252eb9a4ff38faca80e/scripts/tests/test_sampling.mjs)는 위 세 값과 상·하한, 세로 화면에서의 새 위치를 확인합니다.

```bash
node --test scripts/tests/test_sampling.mjs scripts/tests/test_scatter.mjs
```

브라우저의 화면 크기와 배율을 바꿔 검토한 결과입니다. 실제 휴대폰의 발열이나 배터리 소모, 장시간 프레임 속도는 측정하지 않았습니다.
