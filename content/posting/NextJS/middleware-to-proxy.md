---
title: "16버전에서는 middleware가 안보입니다"
date: "2026-11-22"
description: "Next.js 16에서 middleware.ts가 proxy.ts로 바뀐 배경과 변경 사항 정리"
tags: ["nextjs", "middleware", "proxy", "edge-runtime", "express", "authentication"]
---

Next.js 16으로 프로젝트를 올리고 나면 익숙하던 `middleware.ts` 파일에서 경고가 출력된다.

```txt
⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.
```

로그인 여부를 확인해 리다이렉트하거나, 언어별 경로로 보내는 코드를 넣어 두던 그 파일이다. 동작은 그대로인데 이름이 `proxy`로 바뀌었다.

단순한 이름 변경처럼 보이지만, 이 변경에는 Next.js 팀이 수년간 지켜본 "미들웨어를 잘못 쓰는 방식"에 대한 판단이 담겨 있다.

이번 글에서는 미들웨어가 원래 어떤 개념인지, 다른 서버 프레임워크에서는 어떤 역할을 하는지, Next.js의 미들웨어는 무엇이 달랐는지, 그리고 왜 proxy라는 이름으로 바뀌었는지 정리한다.

<br/>

## 미들웨어의 일반적인 의미

미들웨어(Middleware)는 말 그대로 "중간에 끼어 있는 소프트웨어"다. 웹 서버 맥락에서는 **요청이 들어와서 최종 처리 함수(핸들러)에 도달하기 전, 또는 응답이 나가기 전에 거치는 공통 처리 단계**를 의미한다.

```txt
요청 → [미들웨어 1] → [미들웨어 2] → [미들웨어 3] → 핸들러 → 응답
```

모든 요청에 공통으로 필요한 작업을 핸들러마다 반복해서 작성하지 않고, 한 곳에서 처리하기 위해 사용한다. 대표적인 작업은 다음과 같다.

- 요청 로깅
- 인증 토큰 확인, 로그인 사용자 정보 주입
- 요청 본문(body) 파싱
- CORS 헤더 추가
- 에러 처리
- 요청 횟수 제한(rate limit)

<br/>

### Express의 미들웨어

Node.js 진영에서 미들웨어라는 단어를 가장 널리 알린 프레임워크는 Express다. Express에서 미들웨어는 `(req, res, next)`를 받는 함수이고, `next()`를 호출하면 다음 미들웨어로 요청이 넘어간다.

```ts
import express from "express";

const app = express();

app.use(express.json());

app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.use(async (req, res, next) => {
  const token = req.headers.authorization;
  if (!token) return res.status(401).send("Unauthorized");

  req.user = await db.user.findByToken(token);
  next();
});

app.get("/me", (req, res) => {
  res.json(req.user);
});
```

Express 미들웨어의 특징은 다음과 같다.

- 여러 개를 등록하면 순서대로 연결된 체인이 된다.
- 앞의 미들웨어가 `req` 객체에 값을 붙이면 뒤의 핸들러가 그 값을 그대로 사용한다. (`req.user`)
- 핸들러와 같은 프로세스, 같은 런타임에서 실행되므로 DB 접근, 파일 시스템 접근 등 서버가 할 수 있는 모든 일을 할 수 있다.
- 특정 경로에만 적용하거나(`app.use("/admin", ...)`), 라우터 단위로 묶을 수 있다.

즉, Express에서 미들웨어는 **애플리케이션 로직의 일부**다. 핸들러 바로 앞에서 실행되며 핸들러와 데이터를 주고받는다.

<br/>

### 다른 서버 프레임워크의 미들웨어

이름과 형태는 조금씩 다르지만 대부분의 서버 프레임워크가 같은 개념을 가지고 있다.

| 프레임워크 | 이름 | 형태 |
| --- | --- | --- |
| Express | Middleware | `(req, res, next)` 함수 체인 |
| Koa | Middleware | `async (ctx, next)`, `await next()` 전후로 요청과 응답을 모두 다루는 양파(onion) 구조 |
| NestJS | Middleware, Guard, Interceptor | 미들웨어는 Express 방식, 인증은 Guard, 응답 가공은 Interceptor로 역할을 나눔 |
| Spring | Filter, Interceptor | Filter는 서블릿 앞단, Interceptor는 컨트롤러 앞뒤에서 실행 |
| Django | Middleware | 요청과 응답을 감싸는 클래스를 설정 파일에 순서대로 등록 |

공통점은 **애플리케이션 서버 안에서, 핸들러와 같은 환경에서 실행된다**는 점이다. 그래서 미들웨어에서 DB를 조회하고, 그 결과를 핸들러에 넘기는 흐름이 자연스럽다.

<br/>

### 애플리케이션 밖의 "중간 처리": 리버스 프록시

서버 앞단에는 애플리케이션 코드와 별개로 요청을 먼저 받는 계층이 하나 더 존재하는 경우가 많다. Nginx, CDN, 로드 밸런서 같은 **리버스 프록시**다.

```txt
브라우저 → [CDN / Nginx (리버스 프록시)] → [애플리케이션 서버 (미들웨어 → 핸들러)]
```

리버스 프록시가 주로 담당하는 일은 다음과 같다.

- 다른 경로나 다른 서버로 요청 전달(rewrite)
- 리다이렉트
- 헤더 추가, 제거
- 봇 차단, 요청 횟수 제한
- 지역, 언어에 따른 분기

리버스 프록시는 애플리케이션의 내부 데이터를 다루지 않는다. 요청의 URL, 헤더, 쿠키 정도만 보고 **요청을 어디로 보낼지, 통과시킬지 막을지**만 결정한다.

이 구분이 이번 변경을 이해하는 핵심이다. Next.js의 "미들웨어"는 이름은 Express의 미들웨어였지만, 실제로 하는 일은 리버스 프록시에 가까웠다.

<br/>

## Next.js의 미들웨어

### 등장 배경

Next.js의 미들웨어는 2021년 10월 Next.js 12에서 베타로 처음 등장했다. 당시에는 `pages` 폴더 안 여러 위치에 `_middleware.ts`를 두는 중첩 구조였고, 2022년 6월 Next.js 12.2에서 프로젝트 루트의 `middleware.ts` 하나로 정리되며 정식 기능이 되었다.

등장 배경은 Vercel의 Edge Network였다. 정적 페이지는 CDN에서 바로 응답하므로 빠르지만, "로그인 안 한 사용자는 `/login`으로 보낸다", "한국에서 접속하면 `/ko`로 보낸다" 같은 간단한 분기조차 넣으려면 페이지를 서버 렌더링으로 바꾸거나 클라이언트에서 처리해야 했다.

미들웨어는 이 문제를 **사용자와 가까운 CDN 엣지에서 가벼운 코드를 실행해 요청을 분기하는 방식**으로 해결했다. 그래서 처음부터 Node.js가 아닌 Edge Runtime에서 실행되었다.

```ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const token = request.cookies.get("session");

  if (!token) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
```

<br/>

### Express 미들웨어와 다른 점

이름은 같았지만 Next.js 미들웨어는 Express 미들웨어와 구조가 크게 달랐다.

| 구분 | Express 미들웨어 | Next.js 미들웨어 |
| --- | --- | --- |
| 파일 | 원하는 만큼 등록 | 프로젝트에 `middleware.ts` 하나 |
| 체인 | `next()`로 여러 개 연결 | 체인 없음, 함수 하나 |
| 실행 위치 | 핸들러와 같은 서버 프로세스 | 렌더링과 분리된 별도 단계 (기본값 Edge Runtime) |
| 사용 가능한 API | Node.js 전체 | Web API 위주, `fs` 등 Node.js API 사용 불가 (Edge 기준) |
| 핸들러로 데이터 전달 | `req.user = ...` | 불가, 헤더나 쿠키로만 우회 전달 |
| 할 수 있는 일 | 무엇이든 | 리다이렉트, 리라이트, 헤더/쿠키 수정, 응답 반환 |

Next.js 미들웨어가 할 수 있는 일은 결국 **요청을 보고 다음 중 하나를 결정하는 것**뿐이었다.

- 그대로 통과시킨다. (`NextResponse.next()`)
- 다른 URL로 보낸다. (`NextResponse.redirect()`)
- URL은 유지한 채 다른 경로의 결과를 보여 준다. (`NextResponse.rewrite()`)
- 헤더나 쿠키를 수정한다.
- 직접 응답을 반환한다.

이는 앞에서 살펴본 리버스 프록시의 역할 목록과 거의 같다.

<br/>

### 실무에서 주로 사용한 방식

실무에서 `middleware.ts`는 주로 다음 용도로 사용되었다.

**1. 로그인 여부에 따른 리다이렉트**

가장 흔한 용도다. 쿠키에 세션 토큰이 있는지 확인하고, 없으면 로그인 페이지로 보낸다. NextAuth(Auth.js)도 미들웨어 기반의 보호 방식을 제공했다.

**2. 다국어(i18n) 경로 처리**

`Accept-Language` 헤더나 쿠키를 보고 `/` 요청을 `/ko`, `/en`으로 리다이렉트한다. `next-intl` 같은 라이브러리가 미들웨어 형태로 이 기능을 제공한다.

**3. A/B 테스트, 기능 플래그**

쿠키로 사용자 그룹을 나누고, 같은 URL에 대해 서로 다른 페이지로 rewrite한다.

**4. 헤더 추가**

CSP(Content Security Policy) nonce 생성, 보안 헤더 추가, 요청 ID 주입 등에 사용한다.

**5. 봇 차단, 지역 기반 분기**

User-Agent나 접속 국가 정보를 보고 요청을 막거나 다른 페이지로 보낸다.

<br/>

### 잘못 사용된 방식

문제는 "미들웨어"라는 이름 때문에 많은 개발자가 Express 미들웨어처럼 사용하려 했다는 점이다.

- 미들웨어에서 DB를 조회해 사용자 정보를 가져오고, 이를 페이지에 넘기려는 시도
- 여러 미들웨어를 체인으로 연결하려는 시도 (`next-compose-middleware` 같은 라이브러리가 등장한 배경)
- 미들웨어 하나에서 권한 검사를 끝내고, 페이지나 API에서는 인증을 다시 확인하지 않는 구조

특히 세 번째 방식은 보안 문제로 이어졌다.

<br/>

### CVE-2025-29927

2025년 3월, Next.js 미들웨어를 우회할 수 있는 취약점(CVE-2025-29927)이 공개되었다.

Next.js는 미들웨어가 무한히 재귀 호출되는 것을 막기 위해 내부적으로 `x-middleware-subrequest` 헤더를 사용했다. 그런데 외부 요청에 이 헤더를 직접 넣어 보내면 Next.js가 "이미 미들웨어를 거친 내부 요청"으로 판단해 **미들웨어 실행 자체를 건너뛰는** 문제가 있었다.

```http
GET /admin HTTP/1.1
Host: example.com
x-middleware-subrequest: middleware:middleware:middleware:middleware:middleware
```

미들웨어에서만 로그인 여부를 확인하던 서비스는 이 헤더 하나로 보호된 페이지에 접근을 허용하게 되었다. 해당 취약점은 15.2.3, 14.2.25 등에서 수정되었다.

이 사건 이후 Next.js 팀은 미들웨어를 인증의 유일한 수단으로 사용하지 말고, 데이터를 실제로 읽는 곳(서버 컴포넌트, 서버 액션, Route Handler, 데이터 접근 계층)에서 권한을 다시 확인해야 한다는 점을 더 강조하게 되었다.

미들웨어는 **요청을 미리 걸러 사용자 경험을 개선하는 단계**이지, 보안의 마지막 방어선이 아니라는 의미다.

<br/>

### Node.js 런타임 지원

또 하나의 변화는 런타임이다. Edge Runtime의 제약 때문에 미들웨어에서 Node.js 전용 라이브러리(일부 JWT 라이브러리, DB 드라이버 등)를 사용할 수 없다는 요구가 꾸준히 있었다.

Next.js는 15.2에서 미들웨어의 Node.js 런타임을 실험적으로 지원했고, 15.5에서 정식으로 지원했다.

이 시점부터 Next.js 미들웨어는 "엣지에서 실행되는 함수"라는 정체성도 약해졌다. 남은 정체성은 **렌더링 전에 요청을 가로채 분기하는 단계**, 즉 앱 앞에 서 있는 프록시였다.

<br/>

## Next.js 16: middleware에서 proxy로

### 언제 바뀌었나

2025년 10월 출시된 Next.js 16에서 `middleware` 파일 규칙이 deprecated 되고 `proxy`로 이름이 바뀌었다.

<bookmark url="https://nextjs.org/blog/next-16"></bookmark>

<br/>

### 왜 바뀌었나

Next.js 공식 문서는 이름을 바꾼 이유를 다음과 같이 설명한다.

- "middleware"라는 용어는 Express.js의 미들웨어와 혼동되기 쉽고, 이로 인해 기능을 잘못 사용하는 경우가 많았다.
- "proxy"라는 용어는 앱 앞에 네트워크 경계(network boundary)가 있다는 의미를 담고 있으며, 이것이 실제 이 기능의 동작 방식이다.

<bookmark url="https://nextjs.org/docs/messages/middleware-to-proxy"></bookmark>

정리하면 기능을 바꾼 것이 아니라, **원래 하던 일에 맞는 이름을 붙인 것**이다. 앞에서 본 것처럼 Next.js 미들웨어가 할 수 있는 일은 처음부터 리버스 프록시의 역할과 같았다. 이름만 Express를 떠올리게 했을 뿐이다.

이름이 proxy가 되면 개발자가 기대하는 동작도 달라진다. 프록시에서 DB를 조회하고 그 결과를 페이지에 넘기려는 사람은 드물다. 프록시는 요청을 보고 보낼 곳을 정하는 계층이라는 인식이 이미 있기 때문이다.

공식 문서도 함께 다음과 같은 방향을 제시한다.

- 단순한 리다이렉트는 proxy보다 `next.config.ts`의 `redirects` 설정을 먼저 고려한다.
- proxy는 요청 데이터를 보고 판단해야 하는 경우에만 사용한다.
- proxy는 렌더링 코드와 분리되어 실행되므로, 전체 세션 관리나 권한 검사를 proxy에만 의존하지 않는다.

<br/>

### 어떻게 바뀌었나

변경 내용 자체는 단순하다. 파일명과 함수명을 바꾸면 된다.

**변경 전**

```ts
// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  return NextResponse.redirect(new URL("/home", request.url));
}

export const config = {
  matcher: "/about/:path*",
};
```

**변경 후**

```ts
// proxy.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL("/home", request.url));
}

export const config = {
  matcher: "/about/:path*",
};
```

`NextRequest`, `NextResponse`, `matcher` 설정, 파일 위치(프로젝트 루트 또는 `src`)는 그대로다. 함수 이름은 `proxy`로 내보내거나 default export로 내보낸다.

직접 수정하지 않고 공식 codemod를 사용할 수도 있다.

```bash
npx @next/codemod@canary middleware-to-proxy .
```

codemod는 파일명, 함수명, 관련 설정 이름을 바꿔 준다. 다만 내부 로직은 건드리지 않으므로, 인증 로직이 proxy에만 의존하고 있다면 이 기회에 직접 점검하는 것이 좋다.

<br/>

### 무엇이 달라졌나

| 구분 | middleware (~15) | proxy (16~) |
| --- | --- | --- |
| 파일명 | `middleware.ts` | `proxy.ts` |
| 함수명 | `middleware` | `proxy` |
| 기본 런타임 | Edge (15.5부터 Node.js 선택 가능) | Node.js |
| Edge Runtime | 지원 | 지원하지 않음 |
| 설정 이름 | `skipMiddlewareUrlNormalize` 등 | `skipProxyUrlNormalize` 등 |
| 상태 | 16에서 deprecated | 권장 |

눈에 띄는 차이는 두 가지다.

**1. 런타임이 Node.js로 고정되었다**

proxy는 Node.js 런타임에서 실행되며, `runtime` 설정으로 Edge를 선택할 수 없다. 덕분에 Node.js 전용 라이브러리를 별도 우회 없이 사용할 수 있다.

반대로 Edge Runtime에서 실행해야 하는 이유가 있다면 당분간 `middleware.ts`를 계속 사용해야 한다. `middleware.ts`는 16에서도 경고와 함께 동작하지만, 이후 버전에서 제거될 예정이다.

**2. 설정 이름도 함께 바뀌었다**

`next.config.ts`에서 middleware가 들어간 옵션 이름도 proxy로 바뀌었다. 대표적으로 `skipMiddlewareUrlNormalize`는 `skipProxyUrlNormalize`가 되었다.

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  skipProxyUrlNormalize: true,
};

export default nextConfig;
```

그 외 동작, 즉 요청을 가로채 리다이렉트, 리라이트, 헤더 수정, 응답 반환을 하는 기능은 변하지 않았다.

<br/>

## 정리

- 일반적인 서버 프레임워크에서 미들웨어는 핸들러 앞에서 실행되는 **애플리케이션 로직의 일부**이고, 핸들러와 데이터를 주고받는다.
- Next.js의 미들웨어는 처음부터 렌더링과 분리된 단계에서 요청을 분기하는 역할만 했다. 실제 역할은 **리버스 프록시**에 가까웠다.
- 이름 때문에 Express식으로 사용하려는 시도가 많았고, 미들웨어에만 인증을 맡기던 서비스는 CVE-2025-29927 같은 취약점에 그대로 노출되었다.
- Next.js 16은 기능은 유지한 채 이름을 `proxy`로 바꿔 역할을 명확히 했고, 런타임을 Node.js로 정리했다.
- proxy는 요청을 미리 걸러 내는 단계로 사용하고, 실제 권한 검사는 데이터를 읽는 곳에서 다시 하는 것이 바람직하다.

16버전에서 middleware가 보이지 않는 이유는 기능이 사라졌기 때문이 아니라, 처음부터 그 기능에 어울리는 이름이 proxy였기 때문이다.

<br/>

## 참고

<bookmark url="https://nextjs.org/docs/app/getting-started/proxy"></bookmark>

<bookmark url="https://nextjs.org/docs/app/api-reference/file-conventions/proxy"></bookmark>

<bookmark url="https://nextjs.org/blog/cve-2025-29927"></bookmark>
