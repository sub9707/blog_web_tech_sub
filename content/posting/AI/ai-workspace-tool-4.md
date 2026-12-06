---
title: "AI 워크스페이스 툴 제작기 (4) — 토큰 계산기 Gemini 연동"
date: "2026-11-27"
description: "토큰 계산기 구현 마지막 기록"
tags: ["ai", "llm", "token", "gemini", "context-window", "nextjs"]
thumbnail: "/assets/thumbnails/ai/ai-workspace-tool.webp"
---

지난 포스팅에서는 입력한 텍스트를 토큰 칩으로 나눠 보여주는 화면까지 만들었다. 다만 화면의 숫자는 전부 OpenAI 토크나이저(`js-tiktoken`) 기준이었고, 이 프로젝트에서 실제로 쓸 모델은 Gemini이다. Gemini는 토크나이저를 공개하지 않기 때문에 지금까지의 숫자는 어디까지나 근사치였다.

이번 글에서는 Gemini API로 정확한 토큰 수를 받아오고, 모델의 Context Window 대비 사용률을 막대로 보여준 뒤, 같은 입력을 세 토크나이저로 세어 비교했다.

---

# 용어 정리

> **countTokens**
>
> Gemini SDK의 `models.countTokens()`이다. 텍스트를 보내면 해당 모델 기준의 토큰 수를 돌려준다.

> **입력 한도, 출력 한도**
>
> 모델이 한 번에 받을 수 있는 토큰 수(`inputTokenLimit`)와 한 번에 낼 수 있는 토큰 수(`outputTokenLimit`)이다. Gemini는 `models.get()`으로 모델 정보를 조회하면 두 값을 따로 알려준다.

> **출력 예약**
>
> 모델이 답을 쓸 자리를 미리 떼어 두는 값이다. 입력을 한도 끝까지 채우면 모델이 답을 쓸 공간이 남지 않는다. 따라서 출력에 쓸 토큰을 먼저 빼 두고, 남은 만큼만 입력에 쓴다.

---

# Gemini countTokens 서버 라우트

## 서버를 거치는 이유

토큰 수를 받는 `countTokens`를 호출하려면 API Key가 필요하다. 브라우저에서 바로 호출하면 키가 네트워크 요청에 그대로 실려 나가고, 개발자 도구만 열어도 누구나 볼 수 있다. 따라서 브라우저는 내 서버의 `/api/count-tokens`에 텍스트만 보내고, 서버가 키를 붙여 Gemini에 요청하는 구조로 만들어야한다.

```
브라우저 → POST /api/count-tokens { text }
        → Route Handler (서버, API Key 사용)
        → Gemini countTokens
        → { totalToken } 응답
```

모델은 무료 한도가 하루 500회로 가장 넉넉한 **Gemini 3.5 Flash Lite**(`gemini-3.5-flash-lite`)로 정했다. 최신 Flash 모델은 하루 20회가 전부라 개발 중 테스트만으로도 금방 바닥난다.

## 라우트 구현

`src/app/api/count-tokens/route.ts` 전체 코드이다.

로직을 쪼개 핵심적인 부분만 보자.

```ts
import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { requireEnv } from "@/lib/env";

export async function POST(request: NextRequest) {
    // 1. 본문 파싱
    let body: unknown;
    try {
        body = await request.json();
    } catch (error) {
        console.error(error);
        return NextResponse.json(
            { error: '잘못된 JSON 형식입니다.' },
            { status: 400 }
        );
    }

    // 2. 입력 검증
    const text = (body as { text?: unknown } | null)?.text;
    if (typeof text !== 'string' || text.trim() === '') {
        return NextResponse.json(
            { error: 'text는 비어 있지 않은 문자열이어야 합니다.' },
            { status: 400 },
        );
    }

    // 3. 환경변수 확인
    let GEMINI_TOKEN: string;
    let GEMINI_MODEL: string;
    try {
        GEMINI_TOKEN = requireEnv("GEMINI_API_KEY");
        GEMINI_MODEL = requireEnv("GEMINI_MODEL");
    } catch (error) {
        console.error(error);
        return NextResponse.json(
            { error: '서버 설정 오류입니다.' },
            { status: 500 }
        );
    }

    // 4. countTokens 호출
    const googlegen_client = new GoogleGenAI({ apiKey: GEMINI_TOKEN });
    let totalToken;
    try {
        totalToken = await googlegen_client.models.countTokens({ model: GEMINI_MODEL, contents: text });
        if (totalToken.totalTokens) return NextResponse.json({ totalToken:totalToken.totalTokens });
        else return NextResponse.json(
            { error: 'totalToken undefined' },
            { status: 500 }
        );
    } catch (error) {
        console.error(error);
        return NextResponse.json(
            { error: '외부 서비스 설정 오류입니다.' },
            { status: 502 }
        );
    }
}
```

1. **본문 파싱**: 본문이 JSON이 아니면 400을 돌려준다. 무엇이 들어올지 모르므로 결과는 `unknown`으로 받는다.
2. **입력 검증**: `text`가 비어 있거나 문자열이 아니면 400을 돌려준다. `typeof`로 확인한 뒤부터 `text`는 `string`으로 좁혀진다.
3. **환경변수 확인**: API Key나 모델 ID가 없으면 500을 돌려준다. `requireEnv`는 값이 없을 때 에러를 던지는 커스텀 함수다. 브라우저에는 "서버 설정 오류입니다"만 보내고, 어떤 값이 없는지는 서버 로그에만 남긴다.
4. **countTokens 호출**: Gemini에 토큰 수를 요청해 결과를 돌려준다. 호출 자체가 실패(Gemini API 문제)하면 502를, 응답에 토큰 수가 없으면 500을 돌려준다.


## 화면에서 호출

Gemini 호출은 한도에서 그대로 빠져나가므로, 타이핑할 때마다 세지 않고 **"Gemini로 세기" 버튼을 누를 때만** 요청하도록 했다. 타이핑 중에는 o200k 숫자로 대략적인 수치를 잡고, 정확한 값이 필요할 때만 버튼을 누르는 방식이다.

```tsx
// 프론트 단 countToken 호출부

const geminiCountToken = async () => {
  const text = inputState; // 응답을 기다리는 동안 입력이 바뀌어도 보낸 텍스트를 기억
  try {
    setIsGEMINILoading(true);
    setErrorState('');
    const res = await fetch('/api/count-tokens', {
      method: 'POST',
      headers: { "Content-type": 'application/json' },
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (res.ok == false) {
      setErrorState(data.error);
      return
    }
    setGeminiResult({ tokens: data.totalToken, text });
  } catch (error) {
    console.error(error);
    setErrorState(String(error));
  } finally {
    setIsGEMINILoading(false);
  }
}
```
- 결과에는 토큰 수와 함께 **어떤 텍스트를 센 결과인지**도 저장한다. 응답을 기다리는 사이에 사용자가 입력을 고칠 수 있기 때문이다.

## 낡은 값 표시

Gemini 값을 받은 뒤 입력을 고치면, Gemini 숫자만 이전 텍스트 기준으로 남는다. 저장해 둔 `text`를 현재 입력과 비교하면 이 값이 낡았는지 알 수 있다.

```tsx
const isGeminiStale = geminiResult !== null && geminiResult.text !== inputState;
```

낡은 값이면 숫자에 취소선을 긋고 "입력이 바뀌었습니다. 다시 세세요" 문구를 띄웠다. 이 값은 state로 두지 않고 렌더링할 때 계산한다.

![Gemini 토큰 수 표시](/assets/AI/ai-workspace-tool-4/01-gemini-count.webp)

![입력이 바뀌어 낡은 Gemini 값](/assets/AI/ai-workspace-tool-4/02-gemini-stale.webp)

---

# Context Window 사용률과 출력 예약

## 모델 한도 가져오기

모델 한도를 숫자로 적어 두면, 모델을 바꾸거나 Google이 한도를 조정할 때마다 함께 고쳐야 한다. 따라서 Gemini `models.get()`으로 모델 정보를 받아 오는 `/api/model-info` 라우트를 하나 더 만들었다. 구조는 `count-tokens`와 같다.

```ts
const model_info = await googlegen_client.models.get({ model: GEMINI_MODEL });
return NextResponse.json({
  inputTokenLimit: model_info.inputTokenLimit,
  outputTokenLimit: model_info.outputTokenLimit,
});
```

`models.get()`은 모델 이름, 설명, 지원 기능 등 여러 필드를 돌려주지만, 응답에는 화면에 필요한 두 한도만 골라 담았다. 

`gemini-3.5-flash-lite`의 결과는 입력 한도 **1,048,576**, 출력 한도 **65,536**.

## 출력 예약과 사용률 계산

출력 예약은 range 슬라이더와 number 입력으로 조절한다. 두 입력이 같은 값을 보여주므로 state는 `reserve` 하나만 두고, number 입력에 범위를 넘는 값이 들어오지 않도록 0과 출력 한도 사이로 잘랐다.

```tsx
const handleReserve = (e: ChangeEvent<HTMLInputElement>) => {
  const max = modelInfo?.outputTokenLimit ?? Infinity;
  setReserve(Math.min(Math.max(Number(e.target.value), 0), max));
}
```

사용률에 쓸 입력 토큰 수는 낡지 않은 Gemini 값이 있으면 그 값을, 없으면 o200k 추정치를 쓴다.

```tsx
const useGemini = geminiResult !== null && !isGeminiStale;
const inputTokens = useGemini ? geminiResult.tokens : tokenArr_o200k.length;

const usage = modelInfo ? (inputTokens + reserve) / modelInfo.inputTokenLimit * 100 : 0;
const isOver = usage > 100;
```

타이핑하는 동안에는 o200k 값으로 막대가 바로 움직이고, 버튼을 누르면 정확한 Gemini 값으로 바뀐다. 어느 값 기준인지 헷갈리지 않도록 `Gemini` 또는 `추정` 표시를 했다.

계산식은 `(입력 + 출력 예약) / 입력 한도`이다. Gemini는 출력 한도를 입력 한도와 따로 두기 때문에, 출력 예약을 입력 한도에서 빼지 않아도 된다. 다만 입력과 출력이 하나의 한도를 함께 쓰는 모델도 있어서, 그런 모델에서도 한도를 넘지 않도록 출력 예약까지 입력 한도 안에 포함해 계산했다.

## 막대와 경고

막대는 입력 부분과 출력 예약 부분 두 칸으로 그렸다.

```tsx
const limit = modelInfo?.inputTokenLimit ?? 0;
const inputPct = limit ? Math.min(inputTokens / limit * 100, 100) : 0;
const reservePct = limit ? Math.min(reserve / limit * 100, 100 - inputPct) : 0;
```

- 한도를 아직 받지 못해 `limit`가 0이면 폭도 0으로 두어 0으로 나누는 경우를 막았다.
- 출력 예약 칸은 입력 칸이 남긴 공간(`100 - inputPct`)까지만 늘어나게 해 막대가 밖으로 삐져나오지 않게 했다.
- 폭은 인라인 `style`로 넣었다. Tailwind는 빌드 시점에 클래스 문자열을 보고 CSS를 만들기 때문에, `w-[${inputPct}%]`처럼 실행 중에 정해지는 값은 클래스로 만들 수 없다.

사용률이 100%를 넘으면 퍼센트를 빨간색으로 바꾸고 경고 문구를 띄운다.

![Context Window 사용률](/assets/AI/ai-workspace-tool-4/03-context-window.webp)

![한도 초과 경고](/assets/AI/ai-workspace-tool-4/04-context-over.webp)

---

# 비교

완성된 계산기로 같은 입력을 o200k, cl100k, Gemini 세 기준으로 세어 보았다. 글자 수는 코드 포인트 기준이다.

## 언어별

| 입력 | 글자 | 바이트 | o200k | cl100k | Gemini |
|---|---|---|---|---|---|
| `오늘 날씨가 좋다` | 9 | 23 | 6 | 12 | 6 |
| `The weather is nice today` | 25 | 25 | 5 | 5 | 6 |
| `今日は天気がいい` | 8 | 24 | 5 | 8 | 5 |

영어는 글자 수가 한국어의 세 배 가까이 되지만 토큰 수는 비슷하다. 자주 쓰는 영어 단어는 앞 공백과 함께 통째로 토큰 하나가 되기 때문이다.

cl100k에서는 한국어가 12토큰으로 영어의 두 배가 넘었다. 반면 o200k와 Gemini는 한국어, 일본어도 영어와 비슷한 수준. "한국어로 물어보면 토큰을 더 쓴다"는 사실은 최근 토크나이저에서는 차이가 많이 줄었음을 확인할 수 있었다.

## 숫자에서는..

| 입력 | 글자 | 바이트 | o200k | cl100k | Gemini |
|---|---|---|---|---|---|
| `2026` | 4 | 4 | 2 | 2 | 5 |
| `20261127` | 8 | 8 | 3 | 3 | 9 |
| `3.14159` | 7 | 7 | 4 | 4 | 8 |
| `1,000,000` | 9 | 9 | 5 | 5 | 10 |

가장 차이가 컸던 부분이다. tiktoken은 숫자를 최대 세 자리씩 묶지만, Gemini는 네 경우 모두 정확히 **글자 수 + 1**이 나왔다. 로그, 표, 금액처럼 숫자가 많은 데이터를 Gemini에 넘길 때는 tiktoken 추정치를 믿으면 안 된다.

## 공백과 JSON 들여쓰기

| 입력 | 글자 | 바이트 | o200k | cl100k | Gemini |
|---|---|---|---|---|---|
| `hello world` | 11 | 11 | 2 | 2 | 3 |
| `hello····world` (공백 4칸) | 14 | 14 | 3 | 3 | 4 |
| `hello↵world` (줄바꿈) | 11 | 11 | 3 | 3 | 4 |
| 들여쓰기 JSON | 66 | 66 | 31 | 31 | 40 |
| 한 줄 JSON | 40 | 40 | 16 | 15 | 17 |

공백과 줄바꿈도 토큰을 차지한다. 같은 데이터라도 `JSON.stringify(data, null, 2)`로 들여쓰기만 해도 토큰이 거의 두 배가 되었고, Gemini에서는 40과 17로 차이가 더 컸다. 사람이 읽을 JSON이 아니라면 한 줄로 줄여서 보내는 쪽이 싸다.

## 정리

- 영어는 글자가 많아도 단어 단위로 묶여 토큰이 적다.
- 한국어는 cl100k에서 비효율적이었지만, o200k와 Gemini에서는 영어와 비슷한 수준까지 줄었다.
- 글자 수나 바이트 수로는 토큰 수를 예측할 수 없다. 같은 텍스트도 토크나이저(모델)마다 비용과 Context Window 소모가 다르다.
- tiktoken 값은 Gemini 기준으로는 근사치일 뿐이다. 숫자, 공백, 들여쓰기가 많은 입력에서 차이가 크게 벌어진다.