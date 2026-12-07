---
title: "로컬 LLM으로 보안 개발 환경 구축 (Ollama + Continue)"
date: "2026-12-07"
description: "Ollama와 VS Code Continue를 연동해 로컬 코딩 에이전트 환경을 구축해보았다"
tags: ["ai", "llm", "local-llm", "ollama", "continue", "vscode", "보안"]
thumbnail: "/assets/thumbnails/ai/local-llm.webp"
---

외부 SDK를 활용한 프로그램 개발을 시작하면서 한 가지 고민이 생겼다.

평소처럼 LLM AI agent에 SDK 문서와 헤더 파일을 넘겨 분석을 맡기면 편하지만, 그 순간 SDK 자료가 외부 서버로 전송된다. 외부 공개가 허용되지 않은 SDK라면 보안 문제가 되고, 경우에 따라 SDK 유출로 이어질 수도 있다.

그래서 코드와 문서가 PC 밖으로 나가지 않는 **로컬 LLM 개발 환경**을 구축하기로 했다. 엔진은 Ollama를, VS Code 쪽 Agent 익스텐션은 Continue를 사용했다.

<br/>

## 구축 환경

| 항목 | 사양 |
| --- | --- |
| OS | Windows 11 |
| CPU | Intel Core i5-12400F (12세대) |
| RAM | 16GB |
| GPU | Intel Arc A350M (VRAM 4GB) + Intel Iris Xe |

로컬 LLM은 PC 사양이 곧 모델 선택의 기준이 된다. 이 환경에서 정한 기준은 두 가지다.

- **모델 크기**: RAM이 16GB이므로 7~8B 모델은 OS, VS Code와 함께 올리기에 부담이 크다. 코딩 특화 경량 모델인 `qwen2.5-coder:3b`를 선택했다.
  - 모델 이름의 3B는 파라미터(모델이 학습한 가중치 값, [LLM 학습 편 참고](</posts/AI/AI-워크스페이스-툴-제작기-(2)-—-토큰-계산기[1]-토큰화-함수>)) 수가 약 30억(3 Billion) 개라는 뜻이다. 파라미터가 많을수록 답변 품질은 좋아지지만 실행에 필요한 메모리도 함께 늘어난다.
- **CPU 추론**: Intel Arc GPU로 연산을 맡기면 `@` 문자가 끝없이 반복 출력되는 오류가 발생했다. VRAM도 4GB로 작기 때문에 GPU 사용을 끄고 CPU로만 추론하도록 설정했다.

<br/>

## 1. Ollama 설치

Ollama는 Llama, Qwen 같은 오픈 모델을 PC에서 직접 내려받아 실행할 수 있게 해 주는 로컬 LLM 실행 도구다. `ollama run <모델명>` 명령어로 모델 다운로드와 실행을 처리하고, 백그라운드에서 `localhost:11434`로 API 서버를 띄워 VS Code 확장 같은 다른 프로그램이 모델을 호출할 수 있게 한다.

<bookmark url="https://ollama.com/"></bookmark>

### 환경 변수 등록

모델 파일은 수 GB 단위이므로 C 드라이브가 아닌 `F:\Ollama\models`에 저장되도록 먼저 사용자 환경 변수를 등록한다. 같은 방식으로 GPU 오프로드도 비활성화한다.

GPU 오프로드는 모델의 레이어 일부 또는 전체를 GPU 메모리(VRAM)에 올려 GPU가 연산을 나눠 맡게 하는 기능이다. `OLLAMA_NUM_GPU`는 GPU에 올릴 레이어 수를 뜻하며, 0으로 지정하면 GPU에 아무것도 올리지 않으므로 모든 연산을 CPU가 처리한다.

```powershell
[System.Environment]::SetEnvironmentVariable("OLLAMA_MODELS", "F:\Ollama\models", "User")
[System.Environment]::SetEnvironmentVariable("OLLAMA_NUM_GPU", "0", "User")
```

### F 드라이브에 설치

나는 C드라이브보다 F 드라이브가 비교적 여유있어 F드라이브에 설치했다.

설치 파일을 내려받은 뒤 해당 경로에 파일을 옮기고 `/DIR` 옵션으로 설치 경로를 지정한다.

```powershell
New-Item -ItemType Directory -Force -Path "F:\Ollama"
Invoke-WebRequest -Uri "https://ollama.com/download/OllamaSetup.exe" -OutFile "F:\Ollama\OllamaSetup.exe"
Start-Process -FilePath "F:\Ollama\OllamaSetup.exe" -ArgumentList '/DIR="F:\Ollama"'
```

<br/>

## 2. 모델 다운로드 및 동작 확인

환경 변수는 새로 연 터미널부터 적용되므로 PowerShell 창을 새로 열고 모델을 실행한다.

```powershell
ollama run qwen2.5-coder:3b
```

처음 실행하면 모델 다운로드가 진행되고, 완료되면 `F:\Ollama\models\blobs`에 모델 파일이 생성된다. `>>>` 프롬프트가 나타나면 간단한 질문으로 응답을 확인한다.

![PowerShell에서 qwen2.5-coder:3b에 Hello World 코드를 요청한 결과](/assets/AI/local-llm/01-ollama-run-test.png)

정상적인 코드 답변이 출력되면 `/bye`로 종료하고, 설치 목록을 확인한다.

```powershell
ollama list
```

목록에 `qwen2.5-coder:3b`가 표시되고 백그라운드 서버가 `http://localhost:11434`에서 실행 중이면 Ollama 쪽 준비는 끝난다.

<br/>

## 3. VS Code Continue 연동

### 확장 설치

VS Code 확장 마켓(`Ctrl + Shift + X`)에서 **Continue**를 설치한다.

GitHub Copilot 같은 클라우드 기반 AI 확장이 함께 설치되어 있다면 반드시 **사용 안 함** 처리한다. 로컬 모델을 연결하더라도 다른 확장이 코드를 외부로 전송하면 로컬 환경을 구축한 의미가 없어진다.

### 로컬 모드 선택

Continue 패널을 열고 Local 탭을 선택하면 Ollama가 `http://localhost:11434`에서 실행 중인지 자동으로 확인한다.

![Continue 온보딩 화면의 Local 탭, Ollama 실행 확인 표시](/assets/AI/local-llm/02-continue-onboarding.webp)

온보딩 화면은 `llama3.1:8b`, `qwen2.5-coder:1.5b-base`, `nomic-embed-text` 세 모델을 추천하고, 이를 기준으로 기본 설정 파일을 만든다.

![Continue가 생성한 기본 config.yaml, llama3.1:8b 등 세 모델이 등록된 상태](/assets/AI/local-llm/03-continue-default-config.webp)

하지만 앞서 정한 기준대로 16GB RAM과 CPU 추론 환경에서는 8B 모델이 무겁다. 그래서 하단의 **Skip and configure manually**로 넘어가 설정 파일을 직접 수정했다.

### config.yaml 수정

`C:\Users\<사용자명>\.continue\config.yaml`을 아래 내용으로 덮어쓴다.

```yaml
name: Main Config
version: 1.0.0
schema: v1
models:
  - name: Qwen2.5-Coder 3B
    provider: ollama
    model: qwen2.5-coder:3b
    apiBase: http://localhost:11434
    roles:
      - chat
      - edit
      - apply
    defaultCompletionOptions:
      temperature: 0.2
      contextLength: 8192
```

- `apiBase`를 로컬 주소로 고정해 요청이 PC 안의 Ollama 서버로만 전달되도록 한다.
- `temperature`는 0.2로 낮춰 SDK 규격을 다룰 때 답변이 들쭉날쭉하지 않도록 한다.
- `contextLength`는 3B 모델과 RAM 여유를 고려해 8192로 제한했다.

### 텔레메트리 차단

Continue는 사용 통계를 외부로 전송하는 텔레메트리 기능을 기본으로 켜 둔다.

![VS Code 설정에서 Telemetry Level을 off로 지정한 화면](/assets/AI/local-llm/06-vscode-telemetry-level.webp)

Continue는 VS Code 전체 텔레메트리 설정과 `continue.telemetryEnabled` 중 하나라도 꺼져 있으면 텔레메트리를 전송하지 않는다. 따라서 VS Code 설정(`Ctrl + ,`)에서 `telemetry.telemetryLevel`을 검색해 `off`로 지정한다. VS Code 자체의 사용 데이터 전송도 함께 꺼지므로 보안 목적에도 맞다.

`settings.json`을 직접 열어 두 값을 함께 지정해도 된다. 검색에 나타나지 않는 `continue.telemetryEnabled`도 직접 작성하면 그대로 적용된다.

```json
{
  "telemetry.telemetryLevel": "off",
  "continue.telemetryEnabled": false
}
```

<br/>

## 4. 동작 확인

Continue는 설치 직후 튜토리얼 파일을 열어 자동 완성, Edit, Chat, Agent 기능을 안내한다.

![Continue 튜토리얼 파일과 채팅 패널](/assets/AI/local-llm/04-continue-tutorial.webp)

채팅 패널에 코드 작성을 요청하면 답변 코드 블록이 생성되고, 이를 파일로 바로 적용할 수 있다.

![Continue 채팅으로 Hello World 파이썬 코드를 생성해 main.py에 적용한 화면](/assets/AI/local-llm/05-continue-chat-result.webp)

이 과정에서 요청과 응답은 모두 `localhost:11434`를 거치며, 코드나 문서가 외부 서버로 전송되지 않는다.

<br/>

## SDK 분석 워크플로우

3B 경량 모델은 한 번에 처리할 수 있는 컨텍스트가 작기 때문에 자료를 넘기는 방식을 조절해야 한다. 실제로 사용하는 흐름은 다음과 같다.

1. **문서 전처리**: PDF 형태의 SDK 매뉴얼은 마크다운이나 텍스트로 변환해 프로젝트 폴더에 둔다.
2. **핵심 파일만 지정**: 폴더 전체를 넘기지 않고 핵심 헤더(`.h`, `.d.ts`, `.pyi`)와 매뉴얼 파일 1~3개만 `@Files`로 지정해 요약과 분석을 요청한다.
3. **인라인 수정**: 작성한 코드를 선택하고 `Ctrl + I`를 눌러 SDK 규격에 맞는 예외 처리나 리팩토링을 요청한다.
4. **메모리 반환**: 작업이 끝나면 시스템 트레이의 Ollama 아이콘을 우클릭해 **Quit Ollama**를 선택한다. 모델이 점유하던 RAM이 반환된다.

<br/>

## 마치며

클라우드 모델과 비교하면 3B 로컬 모델의 답변 품질은 분명히 떨어진다. 긴 문서를 한 번에 이해하거나 복잡한 설계를 맡기기에는 한계가 있다.

그래도 SDK처럼 외부로 내보낼 수 없는 자료를 다룰 때는 품질보다 보안이 우선이다. 핵심 파일을 좁혀서 넘기고 짧은 단위로 활용하면, 문서 요약이나 예외 처리 보완 정도는 로컬 모델로도 충분히 도움을 받을 수 있다.