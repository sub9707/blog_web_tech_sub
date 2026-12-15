---
title: "Vercel 배포 환경에서 파일 업로드 시 413 Payload Too Large 해결"
date: "2026-12-15"
description: "로컬에서는 정상 동작하던 PDF 업로드가 Vercel에서만 413으로 실패한 원인과 R2 presigned URL 직접 업로드로 전환한 과정 정리"
tags: ["troubleshoot", "vercel", "nextjs", "cloudflare-r2", "presigned-url", "cors"]
draft: true
---

## 배경

회사 홈페이지 관리자 페이지에는 회사소개서 PDF를 교체하는 기능이 있다. 관리자가 PDF를 선택하면 Next.js API 라우트가 파일을 받아 Cloudflare R2에 저장하는 구조다.

새로 만든 회사소개서(7.52MB)를 올리려고 하자 업로드가 실패했다.

<img src="/assets/Troubleshoot/vercel-413/413-pdf-file-info.webp" alt="업로드한 회사소개서 PDF 파일 정보 (7.52MB)" width="280" />

<br/>

## 문제

- 업로드 요청에 `413 Payload Too Large` 응답이 돌아왔다.
- 코드에서 허용한 최대 크기는 10MB였으므로 7.52MB는 통과해야 하는 크기였다.
- 서버 로그에 API 라우트가 실행된 기록이 남아 있지 않았다. 요청이 핸들러에 도달하기 전에 차단된 것이다.
- 로컬 개발 환경(`npm run dev`)에서는 같은 파일이 문제없이 업로드되었다.

로그가 없다는 점이 결정적인 단서였다. 핸들러 안의 검증 로직이 413을 반환한 것이 아니라, 그보다 앞단에서 요청이 잘린 것이다.

<br/>

## 원인 분석

### Vercel Functions의 요청 본문 4.5MB 제한

Vercel Functions는 요청 본문(body) 크기를 **최대 4.5MB**로 제한한다. 이 값을 넘는 요청은 Route Handler가 실행되기 전에 플랫폼 단계에서 `413 FUNCTION_PAYLOAD_TOO_LARGE`로 거부된다.

```
브라우저 ──(7.52MB FormData)──▶ Vercel ✕ 413 FUNCTION_PAYLOAD_TOO_LARGE
                                     (route handler 실행 전에 차단)
```

기존 업로드 구조는 다음과 같았다.

1. 브라우저가 `FormData`에 파일을 담아 Next.js API 라우트로 전송한다.
2. API 라우트가 파일을 받아 R2에 `PutObject`로 저장한다.

파일이 API 라우트를 그대로 통과하므로 Vercel의 4.5MB 제한을 피할 수 없다. 이 제한은 `next.config`나 Vercel 프로젝트 설정으로 올릴 수 없는 플랫폼 제약이다. 결과적으로 코드에 작성해 둔 10MB 검증은 Vercel 제한보다 커서 실제로는 아무 역할도 하지 못하고 있었다.

### 로컬에서는 업로드되는 이유

4.5MB 제한은 Next.js가 아니라 Vercel 플랫폼이 거는 제약이다. Next.js 자체는 Route Handler의 요청 본문 크기를 제한하지 않는다. 그래서 로컬 개발 서버에서는 10MB까지 정상적으로 업로드된다.

게다가 로컬과 운영 환경이 같은 R2 버킷을 사용하고 있었기 때문에, 로컬에서 올린 파일은 운영 사이트에서도 그대로 보였다. 이전 회사소개서가 문제없이 올라가 있었던 것도 이 때문일 가능성이 있다. 파일 크기가 4.5MB 미만이었는지, 로컬이나 R2 대시보드에서 올렸는지는 확인하지 못했다. 이런 구조에서는 제한을 넘는 업로드가 운영 환경에서 한 번도 시도되지 않은 채로 문제가 숨어 있을 수 있다.

<br/>

## 해결 과정

### 파일이 Vercel을 거치지 않도록 구조 변경

제한을 올릴 수 없다면 파일이 Vercel Functions를 지나가지 않게 만들어야 한다. R2는 S3 호환 API를 제공하므로 **presigned URL**을 발급해 브라우저가 R2로 직접 업로드하도록 바꾸었다. 서버는 파일 본문 대신 파일 이름, 타입, 크기 같은 작은 JSON만 주고받는다.

```
1. 브라우저 ──POST {fileName, fileType, fileSize}──▶ API : 검증 후 presigned PUT URL 발급 (5분 유효)
2. 브라우저 ──PUT (PDF 원본)───────────────────────▶ R2  : 직접 업로드
3. 브라우저 ──PUT {key}────────────────────────────▶ API : HeadObject로 업로드 확인 후 기존 파일 삭제
```

### 1단계: presigned URL 발급

API 라우트의 `POST`는 더 이상 파일을 받지 않는다. 인증, PDF 여부, 10MB 이하 여부를 검증한 뒤 5분 동안 유효한 업로드 URL만 돌려준다. 파일명에 포함된 `/`, `\`는 다른 경로에 저장되는 것을 막기 위해 치환한다.

```ts
export async function POST(request: NextRequest) {
  const { fileName, fileType, fileSize } = await request.json();

  if (fileType !== 'application/pdf' || !fileName.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ success: false, error: 'PDF 파일만 업로드 가능합니다.' }, { status: 400 });
  }

  if (fileSize > MAX_FILE_SIZE) {
    return NextResponse.json({ success: false, error: '파일 크기는 10MB를 초과할 수 없습니다.' }, { status: 400 });
  }

  const safeName = fileName.replace(/[\\/]/g, '_');
  const key = `${prefix}${safeName}`;

  const uploadUrl = await getSignedUrl(
    r2Client,
    new PutObjectCommand({ Bucket: bucketName, Key: key, ContentType: 'application/pdf' }),
    { expiresIn: 300 }
  );

  return NextResponse.json({ success: true, data: { uploadUrl, key } });
}
```

### 2단계: 브라우저에서 R2로 직접 업로드

클라이언트는 발급받은 URL로 파일 원본을 `PUT` 요청으로 보낸다. 이 요청은 Vercel을 거치지 않으므로 4.5MB 제한과 무관하다.

```ts
const uploadRes = await fetch(presign.data.uploadUrl, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/pdf' },
  body: file,
});
```

### 3단계: 업로드 완료 처리

브라우저가 보낸 크기 값은 조작될 수 있으므로, 업로드가 끝난 뒤 서버가 `HeadObject`로 실제 객체의 존재 여부와 크기를 다시 확인한다. 제한을 넘으면 업로드된 객체를 삭제하고 오류를 반환한다. 확인이 끝나면 새 파일을 제외한 기존 파일을 정리한다.

```ts
export async function PUT(request: NextRequest) {
  const { key } = await request.json();

  const head = await r2Client.send(new HeadObjectCommand({ Bucket: bucketName, Key: key }));

  if ((head.ContentLength ?? 0) > MAX_FILE_SIZE) {
    await r2Client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: key }));
    return NextResponse.json({ success: false, error: '파일 크기는 10MB를 초과할 수 없습니다.' }, { status: 400 });
  }

  const list = await r2Client.send(new ListObjectsV2Command({ Bucket: bucketName, Prefix: prefix }));

  for (const item of list.Contents ?? []) {
    if (item.Key && item.Key !== key) {
      await r2Client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: item.Key }));
    }
  }
}
```

`key` 역시 클라이언트가 보내는 값이므로, 지정한 prefix로 시작하는지와 하위 경로가 없는 `.pdf`인지 검사한 뒤에 사용한다.

### 삭제 순서 변경

구조를 바꾸면서 삭제 순서도 함께 고쳤다.

| 구분 | 순서 | 업로드 실패 시 |
|---|---|---|
| 기존 | 기존 파일 삭제 → 새 파일 업로드 | 회사소개서가 사라진다 |
| 변경 | 새 파일 업로드 확인 → 기존 파일 삭제 | 기존 파일이 유지된다 |

기존 방식에서는 업로드가 실패하면 사이트에서 회사소개서가 아예 사라지는 문제가 있었다. 새 파일이 저장된 것을 확인한 뒤에 기존 파일을 지우도록 바꾸어 이 위험을 없앴다.

<br/>

## R2 버킷 CORS 설정

브라우저가 다른 출처(R2)로 직접 `PUT` 요청을 보내게 되었으므로 버킷의 CORS 정책도 수정해야 한다. 설정은 Cloudflare 대시보드의 R2 → 버킷 → Settings → CORS Policy에서 변경한다.

기존 정책은 `localhost:3000`의 `GET` 요청만 허용하고 있었다.

<img src="/assets/Troubleshoot/vercel-413/413-r2-cors-before.webp" alt="변경 전 R2 CORS 정책 (localhost GET만 허용)" width="560" />

운영 도메인을 추가하고 `PUT` 메서드와 `Content-Type` 헤더를 허용하도록 변경했다.

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://www.example.com",
      "https://example.com"
    ],
    "AllowedMethods": ["GET", "PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

설정할 때 주의할 점은 다음과 같다.

- Origin 끝에 `/`를 붙이지 않는다. 프로토콜(`http`, `https`)도 정확히 일치해야 한다.
- Vercel Preview 도메인에서 테스트하려면 해당 도메인도 추가해야 한다.
- 이 설정이 빠지면 2단계(R2 직접 업로드)에서 브라우저 콘솔에 CORS 오류가 발생한다.

수정 후 7.52MB PDF가 운영 환경에서 R2에 정상적으로 업로드되는 것을 확인했다.

<br/>

## 정리

- Vercel Functions의 요청 본문은 4.5MB로 제한되며, 이 값은 설정으로 늘릴 수 없다.
- 제한을 넘는 요청은 핸들러 실행 전에 차단되므로 서버 로그가 남지 않는다. 로그가 비어 있는 413은 플랫폼 제한을 먼저 의심한다.
- Next.js 자체에는 이 제한이 없기 때문에 로컬 개발 환경에서는 재현되지 않는다.
- 큰 파일은 스토리지로 직접 업로드하고, 서버는 URL 발급과 업로드 결과 검증만 맡는 구조가 적합하다.

같은 프로젝트의 작업물 이미지 업로드 API도 `FormData`를 API 라우트로 보내는 구조다. 클라이언트에서 5MB 이하로 리사이즈해서 보내기 때문에 대부분은 문제가 없지만, 4.5MB에서 5MB 사이의 파일은 같은 413이 발생할 수 있다. 이 부분도 presigned 방식으로 바꾸거나 클라이언트 제한을 4MB 이하로 낮출 예정이다. 앞으로 Vercel에서 파일을 받는 API를 만들 때는 4.5MB 제한을 전제로 설계해야 한다.

<br/>
