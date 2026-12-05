---
title: "하네스 엔지니어링과 MCP - [1]"
date: "2026-11-27"
description: "하네스 엔지니어링과 MCP 익혀보기"
tags: ["ai", "harness-engineering", "context-engineering", "claude-code"]
thumbnail: "/assets/thumbnails/ai/harness-engineering.webp"
---

AI 에이전트나 LLM을 개발에 활용하면 매우 편리한 시대가 왔다.

하지만 단순 바이브 코딩만으로는 겉잡을 수 없는 수습 불가 코드만 불릴 뿐이고, 이를 보완하기 위한 에이전틱 엔지니어링 기법 혹은 AI 개발 방법론이 나오고 있다. 

기획서 기반 개발, 멀티 에이전트 오케스트레이션, 컨텍스트 엔지니어링 등 다양한 트렌드가 바이브 코딩에 접목되고 있고 이번 포스팅에서는 가장 최신 화두인 하네스 엔지니어링(Harness Engineering)에 대해 알아보고 MCP 사이드 프로젝트를 진행해보려한다.

## 하네스 엔지니어링이란
<figure>
<img src="/assets/AI/harness-engineering/01-horse-harness.webp" alt="말에 채운 하네스의 구조" loading="lazy">
<figcaption>말에 채운 하네스의 구조 (출처: <a href="https://simple.wikipedia.org/wiki/Horse_harness" target="_blank" rel="noopener noreferrer">Wikipedia</a>)</figcaption>
</figure>

하네스(harness)는 원래 말에 채우는 마구를 뜻한다. 힘이 센 말을 원하는 방향으로 끌고 가기 위한 장치다. AI 에이전트에서는 **모델을 제외한 나머지** 모두를 하네스라고 부른다. 에이전트가 읽는 규칙 파일, 쓸 수 있는 도구, 실행 권한, 결과를 검사하는 테스트가 모두 여기에 속한다.

같은 모델을 쓰더라도 어떤 규칙을 주고, 어떤 도구를 쥐여 주고, 결과를 어떻게 검증하느냐에 따라 결과물의 품질이 크게 달라진다. 모델은 사용자가 바꿀 수 없지만 하네스는 직접 설계할 수 있다. 하네스 엔지니어링은 이 바깥 영역을 의도적으로 설계하는 일을 말한다.

이 용어는 2026년 2월 OpenAI가 Codex 팀의 경험을 정리한 글을 공개하면서 널리 알려졌다. 엔지니어의 주된 업무가 코드를 직접 쓰는 일에서 에이전트가 일할 환경을 만드는 일로 옮겨 갔다는 내용이다.

<bookmark url="https://openai.com/index/harness-engineering/"></bookmark>

이후 Thoughtworks의 Birgitta Böckeler가 martinfowler.com에 개념을 정리한 글을 올렸고, 같은 해 4월 Thoughtworks Technology Radar의 대표 주제로 다뤄졌다.

<bookmark url="https://martinfowler.com/articles/exploring-gen-ai/harness-engineering.html"></bookmark>

### 가이드와 센서

Böckeler는 하네스의 구성 요소를 가이드와 센서 두 가지로 나눈다.

가이드는 에이전트 작업 전 방향을 알려주는 장치에 해당한다.
센서는 에이전트 작업 후 결과를 확인해 스스로 고치게 하는 장치이다.

| | 가이드 (feedforward) | 센서 (feedback) |
|---|---|---|
| 동작 시점 | 에이전트가 행동하기 전 | 에이전트가 행동한 후 |
| 역할 | 처음부터 올바른 방향으로 작업하도록 안내 | 결과를 확인해 에이전트가 스스로 고치게 함 |
| 예시 | CLAUDE.md, Skills, 설계 문서, 기획서 | 린트, 타입 체크, 테스트, 코드 리뷰 |

둘 중 하나만 갖추면 문제가 생긴다. 센서만 있으면 에이전트는 같은 실수를 반복한 뒤에야 고치고, 가이드만 있으면 규칙이 실제로 지켜졌는지 확인할 방법이 없다.

### 계산형과 추론형

<figure>
<img src="/assets/AI/harness-engineering/02-claude-md.webp" alt="CLAUDE.md 파일 예시" loading="lazy">
<figcaption>CLAUDE.md 파일 예시 (출처: <a href="https://academy.claude.com/courses/claude-code-101/the-claude-md-file" target="_blank" rel="noopener noreferrer">Claude Academy</a>)</figcaption>
</figure>

가이드와 센서는 다시 동작 방식에 따라 나뉜다.

- **계산형(computational)**: 린터, 타입 체커, 구조 테스트처럼 정해진 규칙대로 동작하는 검사다. 빠르고 결과가 항상 같다.
- **추론형(inferential)**: 다른 AI가 코드를 리뷰하는 방식처럼 모델의 판단에 기대는 검사다. 설계 의도나 가독성처럼 규칙으로 적기 어려운 부분을 볼 수 있지만, 결과가 매번 같다고 보장할 수 없다.

규칙으로 강제할 수 있는 것은 계산형으로 처리하고, 그렇지 않은 부분만 추론형에 맡기는 것이 기본 원칙이다. 예를 들어 "절대경로를 사용할 것"을 CLAUDE.md에 문장으로 적는 것보다 ESLint 규칙으로 막는 편이 확실하다.

### 안쪽 하네스와 바깥 하네스

Claude Code나 Codex 같은 도구에는 시스템 프롬프트, 파일 검색, 편집 기능 같은 기본 하네스가 이미 들어 있다. 이를 안쪽 하네스라고 한다. 개발자가 자기 프로젝트에 맞게 규칙 파일, 훅, 권한 설정, 외부 도구 연결을 덧붙인 부분은 바깥 하네스다. 하네스 엔지니어링에서 실제로 다루는 영역은 바깥 하네스다.


이제 하네스 기본 개념을 알아봤으니 다뤄볼 MCP 개념을 훑어보자.

## MCP란

MCP(Model Context Protocol)는 AI 애플리케이션이 외부 도구와 데이터에 연결되는 방식을 표준화한 프로토콜이다. Anthropic이 2024년 11월에 오픈소스로 공개했다.

<bookmark url="https://www.anthropic.com/news/model-context-protocol"></bookmark>

<figure>
<img src="/assets/AI/harness-engineering/03-mcp-before-after.webp" alt="MCP 도입 전후의 연결 구조 비교" loading="lazy">
<figcaption>MCP 도입 전후의 연결 구조</figcaption>
</figure>

MCP 이전에는 AI 도구마다 GitHub, 데이터베이스, 브라우저 같은 외부 시스템을 연결하는 방식이 제각각이었다. 도구가 N개, 연결할 시스템이 M개라면 N×M개의 연동 코드가 필요했다. MCP는 연결 규격을 하나로 통일해서, 한 번 만든 MCP 서버를 Claude, Cursor, VS Code, ChatGPT 등 여러 도구에서 그대로 쓸 수 있게 한다.

<bookmark url="https://modelcontextprotocol.io"></bookmark>

### 구조

MCP는 세 개념으로 구성된다.

<figure>
<img src="/assets/AI/harness-engineering/04-mcp-architecture.webp" alt="MCP의 호스트, 클라이언트, 서버 구조" loading="lazy">
<figcaption>MCP의 호스트, 클라이언트, 서버 구조</figcaption>
</figure>

- **호스트(Host)**: 사용자가 직접 쓰는 AI 애플리케이션. Claude Code, Claude Desktop, Cursor 등이 해당한다.
- **클라이언트(Client)**: 호스트 안에서 MCP 서버 하나와 연결을 유지하는 부분이다.
- **서버(Server)**: GitHub, 데이터베이스, 브라우저 같은 외부 서비스를 AI가 쓸 수 있도록 연결해 주는 프로그램이다. 로컬에서 표준 입출력(stdio)으로 실행하거나, 원격에서 HTTP로 연결한다.

서버가 제공할 수 있는 기능은 세 가지다.

| 기능 | 설명 | 예시 |
|---|---|---|
| Tools | 모델이 호출해서 실행하는 함수 | 이슈 생성, 쿼리 실행, 페이지 열기 |
| Resources | 모델에게 제공하는 읽기용 데이터 | 파일 내용, DB 스키마, 문서 |
| Prompts | 미리 정의해 둔 작업 템플릿 | 코드 리뷰 요청, 커밋 메시지 작성 |

## 하네스에서의 역할

하네스를 가이드와 센서로 나눠 보면 MCP의 위치가 분명해진다. MCP는 에이전트에게 새로운 도구를 연결하는 통로이고, 연결한 도구가 어떤 일을 하느냐에 따라 가이드가 되기도 하고 센서가 되기도 한다.

- **가이드로 쓰는 경우**: 라이브러리의 최신 공식 문서를 가져오는 MCP 서버를 연결하면, 에이전트는 학습 시점 이후에 바뀐 API를 추측하지 않고 문서를 근거로 코드를 작성한다.
- **센서로 쓰는 경우**: 브라우저를 조작하는 MCP 서버를 연결하면, 에이전트가 수정한 화면을 직접 열어 보고 동작을 확인할 수 있다. 린트와 타입 체크로는 잡을 수 없는 "화면이 실제로 의도대로 동작하는가"를 검사하는 센서가 된다.

<bookmark url="https://github.com/microsoft/playwright-mcp"></bookmark>

다만 MCP 서버를 많이 연결할수록 좋은 것은 아니라고 한다. 연결된 서버의 도구 설명은 에이전트의 컨텍스트를 차지하기 때문에, 쓰지 않는 도구가 많으면 정작 필요한 정보가 들어갈 자리가 줄어든다. 하네스 엔지니어링의 관점에서 MCP는 "무엇을 연결할 수 있는가"보다 "이 프로젝트에 어떤 가이드와 센서가 부족한가"를 먼저 따진 뒤 골라 붙이는 부품이다.

이제 이 두 개념을 적절히 활용한 간단 프로젝트로 익혀보자.