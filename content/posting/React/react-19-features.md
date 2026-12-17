---
title: "[React] React 19 새 기능을 실무 코드로 정리하기"
date: "2026-11-28"
description: "Actions, useActionState, useOptimistic, use부터 19.2의 Activity, useEffectEvent까지 React 19의 새 기능을 직접 조작할 수 있는 데모와 실무 예제로 정리한다"
tags: ["react", "react19", "actions", "useActionState", "useOptimistic", "use", "activity", "useEffectEvent"]
---

React 19는 2024년 12월에 정식 출시되었고, 이후 19.1(2025년 3월), 19.2(2025년 10월)가 이어서 나왔다.

[리액트 버전별 핵심 변화](/posts/React/react-version-history) 글에서는 React 19를 큰 흐름 위주로만 다뤘다. 이번 글에서는 새로 추가된 API를 하나씩 직접 조작해 보면서, 기존 코드의 어떤 부분을 대체하는지와 실무에서 어떻게 쓰는지를 정리한다.

<callout title="이 글에서 다루는 것">

- Actions, `<form action>`, `useActionState`, `useFormStatus`
- `useOptimistic`으로 서버 응답 전에 화면 먼저 바꾸기
- `use`로 Promise와 Context 읽기
- 컴포넌트 안에서 `<title>`, `<meta>` 렌더링하기, 리소스 미리 불러오기
- ref를 props로 받기, Context를 Provider로 쓰기 등 작은 변화들
- React 19.2의 `<Activity>`, `useEffectEvent`
- 업그레이드할 때 확인해야 할 항목

</callout>

<callout title="데모 안내" variant="point">

글 중간의 데모는 모두 이 블로그가 쓰는 **React 19.2.4**를 그대로 불러와 실행한다. 훅의 동작을 흉내 낸 것이 아니라 실제 `useActionState`, `useOptimistic`이 동작한다.

반면 서버는 전부 가상이다. `setTimeout`으로 응답 지연을 만들고, 데이터도 임의로 만든 값이다. 각 데모 아래의 **가상 서버 로그** 패널에서 응답 지연 시간과 실패 여부를 바꿀 수 있다.

</callout>

<br/>

## 한눈에 보기

| 기능 | 해결하는 문제 | 버전 |
| --- | --- | --- |
| Actions (async transition) | 로딩, 에러 상태를 매번 직접 만들어야 하는 문제 | 19.0 |
| `useActionState` | 폼 제출 결과(에러, 성공 메시지)를 상태로 관리하는 코드 | 19.0 |
| `useFormStatus` | 제출 버튼까지 pending 상태를 props로 내려 주는 문제 | 19.0 |
| `useOptimistic` | 서버 응답을 기다리는 동안 화면이 멈춰 보이는 문제 | 19.0 |
| `use` | effect 안에서 데이터를 불러오고 상태에 넣는 코드 | 19.0 |
| Document Metadata | `<title>`, `<meta>`를 바꾸기 위해 라이브러리가 필요했던 문제 | 19.0 |
| ref as prop | `forwardRef`로 컴포넌트를 감싸야 했던 문제 | 19.0 |
| `<Activity>` | 화면을 숨기면 입력 중이던 상태가 사라지는 문제 | 19.2 |
| `useEffectEvent` | effect 안에서 최신 값만 읽고 싶은데 의존성에 넣어야 했던 문제 | 19.2 |

<br/>

## Actions: 비동기 함수를 transition에 넣기

React 18까지는 서버에 요청을 보내는 버튼 하나를 만들 때도 다음과 같은 상태를 직접 관리했다.

```tsx
function NicknameForm() {
  const [nickname, setNickname] = useState('');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setIsPending(true);
    setError(null);
    try {
      await updateNickname(nickname);
      router.push('/mypage');
    } catch (e) {
      setError('저장에 실패했습니다.');
    } finally {
      setIsPending(false);
    }
  }

  return (
    <button onClick={handleSubmit} disabled={isPending}>
      저장
    </button>
  );
}
```

React 19에서는 `startTransition`에 async 함수를 넘길 수 있다. 함수가 끝날 때까지 `isPending`이 `true`로 유지된다.

```tsx
function NicknameForm() {
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit() {
    startTransition(async () => {
      const result = await updateNickname(nickname);
      if (result.error) {
        setError(result.error);
        return;
      }
      startTransition(() => router.push('/mypage'));
    });
  }

  return (
    <button onClick={handleSubmit} disabled={isPending}>
      저장
    </button>
  );
}
```

React 공식 문서는 이렇게 transition 안에서 실행되는 비동기 함수를 **Action**이라고 부른다. Action으로 실행하면 React가 다음 일을 대신 처리한다.

- 요청이 시작되면 `isPending`을 `true`로 바꾸고, 끝나면 `false`로 되돌린다
- `useOptimistic`으로 바꾼 화면을 요청이 끝날 때 원래 값으로 되돌린다
- Action 안에서 던진 에러를 가장 가까운 Error Boundary로 보낸다
- `<form>`에 연결된 경우, 제출이 끝나면 폼 입력값을 초기화한다

<callout title="await 뒤의 상태 변경" variant="note">

현재 React는 `await` 이후에 호출한 `setState`를 같은 transition으로 묶지 못한다. 위 예제에서 `router.push`를 다시 `startTransition`으로 감싼 이유가 여기에 있다. `await` 뒤에서 transition으로 처리해야 하는 상태 변경은 `startTransition`으로 한 번 더 감싼다.

</callout>

<br/>

## form action과 useActionState

React 19에서는 `<form>`의 `action` prop에 URL 문자열 대신 함수를 넘길 수 있다. 함수는 `FormData`를 인자로 받는다.

```tsx
<form action={async (formData) => {
  await saveProfile(formData.get('nickname'));
}}>
  <input name="nickname" />
  <button type="submit">저장</button>
</form>
```

여기에 `useActionState`를 함께 쓰면, Action이 반환한 값을 상태로 바로 받을 수 있다.

```tsx
const [state, formAction, isPending] = useActionState(action, initialState);
```

- `action(prevState, formData)`: 이전 상태와 폼 데이터를 받아 다음 상태를 반환하는 함수
- `state`: 마지막으로 Action이 반환한 값
- `formAction`: `<form action>`이나 `<button formAction>`에 넘길 함수
- `isPending`: Action이 실행 중인지 여부

실무에서는 Action이 다음과 같은 모양의 값을 반환하도록 맞춰 두면 편하다.

```ts
type ProfileState =
  | { status: 'idle'; values: ProfileValues }
  | { status: 'success'; message: string; values: ProfileValues }
  | { status: 'invalid'; fieldErrors: Partial<Record<keyof ProfileValues, string>>; values: ProfileValues }
  | { status: 'error'; message: string; values: ProfileValues };
```

`values`를 함께 반환하는 이유는 폼 초기화 때문이다. Action이 끝나면 React가 폼을 초기화하므로, 검증에 실패했을 때 사용자가 입력한 값이 사라진다. 입력값을 `values`로 돌려받아 `defaultValue`에 넣으면, 초기화되더라도 입력한 값이 그대로 남는다.

### useFormStatus

제출 버튼에 로딩 상태를 보여 주려면 지금까지는 `isPending`을 props로 내려야 했다. `useFormStatus`는 자신을 감싸는 가장 가까운 `<form>`의 제출 상태를 바로 읽는다.

```tsx
import { useFormStatus } from 'react-dom';

function SubmitButton() {
  const { pending, data } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? `'${data?.get('nickname')}' 저장 중` : '저장하기'}
    </button>
  );
}
```

`useFormStatus`는 반드시 `<form>` **안에서 렌더링되는 컴포넌트**에서 호출해야 한다. `<form>`을 렌더링하는 컴포넌트 자신에서 호출하면 항상 `pending: false`가 나온다.

아래 데모에서 닉네임에 `admin`을 넣으면 가상 서버가 409(중복)를 돌려준다. 서버 패널에서 **항상 실패**를 고르면 500 에러가 났을 때의 화면도 확인할 수 있다. 오른쪽 패널에서 `useActionState`가 반환한 상태가 어떻게 바뀌는지 함께 본다.

<interactive-demo src="/assets/React/react-19/demos/form-actions.html" title="useActionState + useFormStatus" height="660" caption="검증 실패, 409, 500 응답이 모두 useActionState의 반환값으로 들어온다"></interactive-demo>

### Next.js에서 쓰는 방법

실무에서 `useActionState`를 가장 많이 쓰는 곳은 Next.js App Router의 Server Function(`'use server'`)과 함께 쓰는 폼이다. Action 함수를 서버 파일로 옮기기만 하면 된다.

```ts
// app/settings/profile/actions.ts
'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

const ProfileSchema = z.object({
  nickname: z.string().min(2, '닉네임은 2자 이상이어야 합니다.').max(12),
  bio: z.string().max(40),
});

export async function updateProfile(prevState: ProfileState, formData: FormData): Promise<ProfileState> {
  const values = {
    nickname: String(formData.get('nickname') ?? ''),
    bio: String(formData.get('bio') ?? ''),
  };

  const parsed = ProfileSchema.safeParse(values);
  if (!parsed.success) {
    return { status: 'invalid', fieldErrors: z.flattenError(parsed.error).fieldErrors, values };
  }

  const isTaken = await db.user.exists({ nickname: values.nickname });
  if (isTaken) {
    return { status: 'invalid', fieldErrors: { nickname: '이미 사용 중인 닉네임입니다.' }, values };
  }

  await db.user.update({ nickname: values.nickname, bio: values.bio });
  revalidatePath('/settings/profile');
  return { status: 'success', message: '저장되었습니다.', values };
}
```

```tsx
// app/settings/profile/ProfileForm.tsx
'use client';

import { useActionState } from 'react';
import { updateProfile } from '@/app/settings/profile/actions';

export default function ProfileForm({ initialValues }: { initialValues: ProfileValues }) {
  const [state, formAction] = useActionState(updateProfile, { status: 'idle', values: initialValues });

  return (
    <form action={formAction}>
      <input name="nickname" defaultValue={state.values.nickname} />
      {state.status === 'invalid' && <p>{state.fieldErrors.nickname}</p>}
      <textarea name="bio" defaultValue={state.values.bio} />
      <SubmitButton />
    </form>
  );
}
```

이 구조의 장점은 다음과 같다.

- 클라이언트에 `fetch`, API 라우트, 로딩 상태 코드가 없다
- 서버 검증 결과가 그대로 화면 상태가 된다
- 자바스크립트가 아직 로드되지 않은 상태에서도 폼 제출이 동작한다 (Server Function을 쓰는 경우)

<br/>

### 액션은 순서대로 실행된다

`useActionState`에는 잘 알려지지 않은 특징이 하나 더 있다. 같은 Action을 여러 번 호출하면 **앞의 Action이 끝난 뒤에 다음 Action을 실행한다.** 그리고 다음 Action은 앞 Action이 반환한 값을 `prevState`로 받는다.

이 특징이 실제로 문제를 해결하는 대표적인 예가 장바구니 수량 변경이다. 사용자가 `+` 버튼을 빠르게 여러 번 누르면 요청이 동시에 여러 개 나가고, 네트워크 상황에 따라 **먼저 보낸 요청이 나중에 도착**할 수 있다. 기존 방식은 마지막에 도착한 응답으로 화면을 덮어쓰기 때문에, 사용자가 누른 값과 다른 값이 남는다.

아래 데모의 가상 서버는 요청마다 응답 시간이 크게 달라지도록 설정되어 있다. 양쪽 `+` 버튼을 빠르게 5번 이상 누르고 결과를 비교한다.

<interactive-demo src="/assets/React/react-19/demos/action-queue.html" title="액션 순차 처리" height="660" caption="왼쪽은 응답이 도착한 순서대로, 오른쪽은 요청을 보낸 순서대로 반영된다"></interactive-demo>

```tsx
const [qty, dispatch, isPending] = useActionState(async (prevQty: number, delta: number) => {
  const result = await updateCartQuantity(itemId, prevQty + delta);
  return result.qty;
}, initialQty);

function handlePlus() {
  startTransition(() => dispatch(1));
}
```

`<form>` 밖에서 `dispatch`를 호출할 때는 위처럼 `startTransition`으로 감싸야 `isPending`이 정상적으로 동작한다.

다만 순서대로 실행한다는 것은 그만큼 느리다는 뜻이기도 하다. 데모에서도 오른쪽은 마지막 값이 반영될 때까지 시간이 오래 걸린다. 실무에서는 다음 기준으로 고른다.

- 순서가 중요한 요청 (수량 변경, 단계별 저장): `useActionState` + `useOptimistic`으로 화면은 바로 바꾸고 요청은 순서대로 보낸다
- 마지막 요청만 의미 있는 요청 (검색어 자동완성): `useActionState`가 아니라 이전 요청을 취소(`AbortController`)하거나 디바운스한다

<br/>

## useOptimistic: 서버 응답 전에 화면 먼저 바꾸기

좋아요 버튼을 눌렀는데 1초 뒤에 하트가 채워진다면 사용자는 버튼이 고장 났다고 느낀다. 그래서 요청이 성공할 것이라고 가정하고 화면을 먼저 바꾸는 방식을 낙관적 업데이트(Optimistic Update)라고 한다.

이전에는 실패했을 때 원래 값으로 되돌리는 코드까지 직접 작성해야 했다. `useOptimistic`은 이 되돌리는 과정을 React가 처리한다.

```tsx
const [likes, setLikes] = useState({ count: 128, liked: false });
const [optimisticLikes, setOptimisticLikes] = useOptimistic(
  likes,
  (current, liked: boolean) => ({ count: current.count + (liked ? 1 : -1), liked }),
);

function toggleLike() {
  const next = !optimisticLikes.liked;
  startTransition(async () => {
    setOptimisticLikes(next);
    const result = await sendLike(postId, next);
    startTransition(() => setLikes(result));
  });
}
```

동작 순서는 다음과 같다.

1. `setOptimisticLikes`를 호출하면 `optimisticLikes`가 즉시 바뀐다
2. 요청이 진행되는 동안 화면은 `optimisticLikes`를 보여 준다
3. Action이 끝나면 `optimisticLikes`는 사라지고 원래 상태인 `likes`를 다시 보여 준다
4. 요청이 성공해 `setLikes`로 `likes`를 갱신했다면 새 값이, 실패해서 갱신하지 않았다면 이전 값이 남는다

즉 실패했을 때 되돌리는 코드를 따로 쓰지 않아도, **성공했을 때 실제 상태를 갱신하지 않으면** 자동으로 원래 화면으로 돌아간다.

아래 데모에서 서버 패널을 **50% 실패**로 바꾸고 좋아요와 댓글을 여러 번 보내 본다. 오른쪽 위에서 `useOptimistic`을 끄면 응답을 기다리는 방식과 비교할 수 있다.

<interactive-demo src="/assets/React/react-19/demos/optimistic.html" title="useOptimistic" height="760" caption="실패한 요청은 화면에서 자동으로 사라지고, 다시 보내기 버튼으로 남는다"></interactive-demo>

댓글처럼 폼에서 쓸 때는 다음과 같이 작성한다.

```tsx
const [comments, setComments] = useState<Comment[]>(initialComments);
const [optimisticComments, addOptimisticComment] = useOptimistic(
  comments,
  (current, draft: Comment) => [...current, { ...draft, sending: true }],
);

async function formAction(formData: FormData) {
  const text = String(formData.get('text'));
  addOptimisticComment({ id: crypto.randomUUID(), author: me.name, text });
  try {
    const saved = await createComment(postId, text);
    startTransition(() => setComments((prev) => [...prev, saved]));
  } catch {
    toast.error('댓글 등록에 실패했습니다.');
  }
}
```

`sending: true` 같은 표시를 넣어 두면 아직 서버에 저장되지 않은 항목을 흐리게 보여 줄 수 있다.

<callout title="낙관적 업데이트를 쓰면 안 되는 곳" variant="target">

실패 가능성이 낮고, 실패해도 되돌리면 되는 동작에만 쓴다.

- 적합: 좋아요, 북마크, 댓글 작성, 할 일 체크, 장바구니 담기
- 부적합: 결제, 주문 확정, 재고 차감, 송금처럼 사용자가 결과를 확신하고 다음 행동을 하면 안 되는 동작

</callout>

<br/>

## use: Promise와 Context를 렌더링 중에 읽기

`use`는 Promise나 Context를 인자로 받아 그 값을 읽는 API다. Promise가 아직 끝나지 않았으면 가장 가까운 `<Suspense>`의 fallback을 보여 주고, 실패하면 가장 가까운 Error Boundary로 에러를 보낸다.

```tsx
function OrderList({ ordersPromise }: { ordersPromise: Promise<Order[]> }) {
  const orders = use(ordersPromise);
  return orders.map((order) => <OrderItem key={order.id} order={order} />);
}
```

다른 훅과 달리 `use`는 조건문과 반복문 안에서도 호출할 수 있다.

```tsx
function PriceTag({ price, showLocalCurrency }: Props) {
  if (!showLocalCurrency) return <span>{price}원</span>;
  const currency = use(CurrencyContext);
  return <span>{currency.format(price)}</span>;
}
```

### Promise는 어디서 만들어야 할까

`use`를 쓸 때 가장 많이 하는 실수는 렌더링 중에 Promise를 새로 만드는 것이다.

```tsx
function OrderList() {
  const orders = use(fetchOrders());
  return ...;
}
```

이 코드는 렌더링될 때마다 새 Promise를 만든다. Promise가 끝나 다시 렌더링하면 또 새 Promise가 만들어지므로 요청이 끝없이 반복된다. React도 콘솔에 "uncached promise" 경고를 띄운다.

Promise는 다음 중 한 곳에서 만들어 전달해야 한다.

- Server Component에서 만들어 Client Component로 전달한다
- 이벤트 핸들러에서 만들어 상태에 저장한다
- 캐시를 지원하는 라이브러리(TanStack Query, SWR 등)나 직접 만든 캐시에서 가져온다

Promise를 만드는 위치는 성능에도 영향을 준다. 부모가 데이터를 받은 뒤에야 자식이 요청을 시작하는 구조라면 요청이 차례로 이어지는 **워터폴**이 생긴다. 반대로 필요한 Promise를 한 곳에서 한 번에 만들어 내려 주면 요청이 동시에 시작된다.

아래 데모는 같은 마이페이지 대시보드를 두 방식으로 불러온다. 위쪽 타임라인에서 요청이 언제 시작하고 끝나는지 비교한다. 서버 패널에서 **항상 실패**를 고르고 새로고침하면, 실패한 영역만 Error Boundary로 바뀌고 해당 영역만 다시 시도할 수 있다.

<interactive-demo src="/assets/React/react-19/demos/use.html" title="use(Promise) + Suspense" height="900" caption="병렬 방식은 가장 느린 요청 시간만큼, 워터폴 방식은 모든 요청 시간을 더한 만큼 걸린다"></interactive-demo>

### Next.js에서 쓰는 방법

App Router에서는 Server Component에서 `await` 없이 Promise만 만들어 Client Component로 넘기는 방식을 많이 쓴다. 서버에서 데이터 요청이 바로 시작되고, 페이지의 나머지 부분은 데이터를 기다리지 않고 먼저 스트리밍된다.

```tsx
// app/mypage/page.tsx
import { Suspense } from 'react';
import OrderList from '@/app/mypage/OrderList';
import { getOrders, getRecommendations } from '@/services/mypage';

export default function MyPage() {
  const ordersPromise = getOrders();
  const recommendationsPromise = getRecommendations();

  return (
    <>
      <Suspense fallback={<OrderListSkeleton />}>
        <OrderList ordersPromise={ordersPromise} />
      </Suspense>
      <Suspense fallback={<RecommendationSkeleton />}>
        <Recommendations promise={recommendationsPromise} />
      </Suspense>
    </>
  );
}
```

```tsx
// app/mypage/OrderList.tsx
'use client';

import { use } from 'react';

export default function OrderList({ ordersPromise }: { ordersPromise: Promise<Order[]> }) {
  const orders = use(ordersPromise);
  const [filter, setFilter] = useState<OrderStatus>('all');
  ...
}
```

`OrderList`는 필터처럼 브라우저 상호작용이 필요해서 Client Component지만, 데이터 요청은 서버에서 이미 시작된 상태다.

<callout title="try/catch 안에서는 쓸 수 없다" variant="note">

`use`는 `try/catch` 블록 안에서 호출할 수 없다. 에러 처리는 Error Boundary로 하거나, Promise 쪽에서 `.catch()`로 기본값을 반환하도록 만든다.

</callout>

<br/>

## Document Metadata와 리소스 미리 불러오기

React 19부터는 컴포넌트 안 어디서든 `<title>`, `<meta>`, `<link>`를 렌더링하면 React가 이를 `<head>`로 옮긴다. 이전에는 `react-helmet` 같은 라이브러리가 필요했다.

```tsx
function ProductPage({ product }: { product: Product }) {
  return (
    <article>
      <title>{`${product.name} | 데브스토어`}</title>
      <meta name="description" content={product.description} />
      <meta property="og:image" content={product.image} />
      <link rel="canonical" href={`https://devstore.example.com/products/${product.id}`} />
      <h1>{product.name}</h1>
    </article>
  );
}
```

함께 추가된 리소스 API는 다음과 같다. 모두 `react-dom`에서 가져온다.

| API | 하는 일 |
| --- | --- |
| `preload(href, { as })` | 곧 쓸 이미지, 폰트, 스타일시트를 미리 받는다 |
| `preinit(href, { as })` | 스크립트나 스타일시트를 받고 바로 실행, 적용한다 |
| `preconnect(href)` | 곧 요청할 서버와 미리 연결해 둔다 |
| `prefetchDNS(href)` | 도메인의 DNS 조회만 미리 해 둔다 |

스타일시트는 `<link rel="stylesheet" precedence="default">`처럼 `precedence`를 주면, 여러 컴포넌트에서 같은 파일을 렌더링해도 한 번만 넣고 우선순위 순서대로 정렬한다. 해당 스타일시트가 다 받아질 때까지 그 컴포넌트를 보여 주지 않기 때문에 스타일이 적용되지 않은 화면이 잠깐 보이는 문제도 막는다.

아래 데모는 상품 상세 페이지를 바꿀 때 실제 `document.head`가 어떻게 바뀌는지 보여 준다. 품절 상품(무선 마우스 M3)은 깊은 곳에 있는 `StockBadge` 컴포넌트가 `<meta name="robots" content="noindex">`를 렌더링한다. 상품 버튼에 마우스를 올리면 `preload()`로 이미지를 먼저 받고, 상품 데이터 요청도 미리 시작한다.

<interactive-demo src="/assets/React/react-19/demos/metadata.html" title="Document Metadata + preload" height="820" caption="초록색 줄이 React가 head에 넣은 태그다. 다른 상품으로 바꾸면 이전 태그는 제거된다"></interactive-demo>

<callout title="Next.js를 쓰고 있다면" variant="target">

Next.js App Router에는 이미 `metadata` 객체와 `generateMetadata`가 있다. 이 방식은 서버에서 head를 완성해서 보내기 때문에 검색 엔진 수집에 더 안정적이다. React 19의 메타데이터 기능은 프레임워크 없이 쓰는 SPA나, 클라이언트에서만 바뀌는 값(읽지 않은 알림 수를 탭 제목에 표시하는 등)에 쓰는 것이 좋다.

</callout>

<br/>

## 작은 변화들

### ref를 props로 받는다

함수 컴포넌트가 `ref`를 일반 props처럼 받을 수 있다. `forwardRef`는 더 이상 필요하지 않고, 이후 버전에서 제거될 예정이다.

```tsx
function TextInput({ ref, ...props }: React.ComponentProps<'input'>) {
  return <input ref={ref} {...props} />;
}
```

공식 codemod로 기존 `forwardRef`를 한 번에 바꿀 수 있다.

### ref 콜백에서 정리 함수를 반환한다

ref 콜백이 함수를 반환하면, 요소가 사라질 때 React가 그 함수를 호출한다. `IntersectionObserver`, `ResizeObserver`처럼 DOM 요소에 붙였다 떼야 하는 코드를 `useEffect` 없이 작성할 수 있다.

```tsx
function LazyImage({ src, alt }: { src: string; alt: string }) {
  const [visible, setVisible] = useState(false);

  return (
    <div
      ref={(node) => {
        if (!node) return;
        const observer = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) setVisible(true);
        });
        observer.observe(node);
        return () => observer.disconnect();
      }}
    >
      {visible && <img src={src} alt={alt} />}
    </div>
  );
}
```

정리 함수가 생기면서, TypeScript에서는 ref 콜백이 값을 암묵적으로 반환하는 코드(`ref={(node) => (inputRef = node)}`)가 타입 에러로 바뀌었다. 중괄호로 감싸 반환값을 없애면 된다.

### Context를 Provider로 쓴다

`<ThemeContext.Provider>` 대신 `<ThemeContext>`를 바로 쓸 수 있다.

```tsx
const ThemeContext = createContext<Theme>('light');

function App({ children }: { children: React.ReactNode }) {
  return <ThemeContext value="dark">{children}</ThemeContext>;
}
```

### useDeferredValue의 초기값

`useDeferredValue`에 두 번째 인자로 초기값을 줄 수 있다. 첫 렌더링에서는 초기값을 쓰고, 실제 값은 백그라운드에서 렌더링한다.

```tsx
const deferredQuery = useDeferredValue(query, '');
```

### 에러 처리 방식 변경

렌더링 중 발생한 에러를 콘솔에 중복으로 출력하던 문제가 정리되었다.

- Error Boundary가 잡지 못한 에러는 `window.reportError`로 전달된다
- Error Boundary가 잡은 에러는 `console.error`로 한 번 출력된다

`createRoot`에 `onCaughtError`, `onUncaughtError` 옵션을 넘기면 에러 수집 도구(Sentry 등)로 보내는 위치를 한 곳으로 모을 수 있다.

```tsx
createRoot(container, {
  onUncaughtError: (error, info) => reportToSentry(error, info.componentStack),
  onCaughtError: (error, info) => reportToSentry(error, info.componentStack, { handled: true }),
});
```

하이드레이션 에러 메시지도 개선되었다. 이전에는 같은 에러가 여러 번 출력되었지만, 이제는 서버와 클라이언트의 차이를 diff 형태로 한 번만 보여 준다.

<br/>

## React 19.2: Activity

`<Activity>`는 화면의 일부를 **없애지 않고 숨기는** 컴포넌트다.

```tsx
<Activity mode={isVisible ? 'visible' : 'hidden'}>
  <ReviewForm />
</Activity>
```

조건부 렌더링(`{isVisible && <ReviewForm />}`)과 비교하면 차이는 다음과 같다.

| | 조건부 렌더링 | `<Activity mode="hidden">` |
| --- | --- | --- |
| DOM | 제거 | 남겨 두고 `display: none` |
| 컴포넌트 상태 | 사라짐 | 유지 |
| effect | 정리 | 정리 (다시 보이면 다시 실행) |
| 업데이트 | 없음 | 다른 작업이 없을 때 낮은 우선순위로 처리 |

숨겨진 동안 effect를 정리하기 때문에 타이머, 구독, 폴링 같은 작업은 멈춘다. 반면 `useState`로 들고 있던 값은 남아 있다. 숨겨진 상태에서도 렌더링은 낮은 우선순위로 진행되므로, 사용자가 곧 열 화면을 미리 그려 두는 용도로도 쓸 수 있다.

아래 데모의 양쪽 패널에서 **리뷰 작성** 탭에 글을 쓰고 다른 탭에 다녀온다. 그다음 **실시간 재고** 탭을 열었다 닫으면서 서버 로그에 폴링이 언제 시작되고 정리되는지 확인한다.

<interactive-demo src="/assets/React/react-19/demos/activity.html" title="Activity" height="700" caption="Activity 쪽은 탭을 옮겨도 작성 중인 리뷰가 남아 있고, 숨겨진 탭의 폴링은 멈춘다"></interactive-demo>

실무에서는 다음과 같은 곳에 쓴다.

- 탭 UI: 탭을 옮겨도 입력 중인 내용, 스크롤 위치를 유지한다
- 모달, 사이드 패널: 닫았다 다시 열어도 이전 상태를 유지한다
- 다음 화면 미리 그리기: 사용자가 누를 가능성이 높은 화면을 숨긴 상태로 먼저 렌더링한다

<callout title="Activity를 쓸 때 주의할 점" variant="note">

- 숨겨진 화면도 DOM과 메모리를 차지한다. 항목이 많은 목록 화면을 여러 개 숨겨 두면 오히려 느려질 수 있다
- `<video>`, `<audio>`는 `display: none`이 되어도 계속 재생된다. effect의 정리 함수에서 직접 멈춰야 한다
- effect의 정리 함수를 제대로 작성하지 않은 컴포넌트는 숨겨졌다 보일 때 구독이 중복될 수 있다. StrictMode에서 effect가 두 번 실행되어도 문제없는 코드라면 대부분 안전하다

</callout>

<br/>

## React 19.2: useEffectEvent

effect 안에서 어떤 값을 **읽기만** 하고 싶은데, 그 값이 바뀔 때마다 effect가 다시 실행되는 문제가 있다.

상담 채팅에 연결되면 "OO님, 연결되었습니다" 알림을 띄우는 코드를 예로 들면 다음과 같다.

```tsx
useEffect(() => {
  const connection = createConnection(roomId);
  connection.on('connected', () => {
    showNotification(`${nickname}님, 연결되었습니다.`, theme);
  });
  connection.connect();
  return () => connection.disconnect();
}, [roomId, nickname, theme]);
```

연결에 필요한 값은 `roomId` 하나뿐이다. 하지만 effect 안에서 `nickname`, `theme`를 쓰기 때문에 의존성 배열에 넣어야 하고, 그 결과 **테마만 바꿔도 채팅 연결이 끊겼다가 다시 연결된다.** 그렇다고 의존성 배열에서 빼면 오래된 값을 읽는 버그가 생기고 lint 경고도 뜬다.

`useEffectEvent`는 effect에서 호출하지만 의존성에는 포함되지 않는 함수를 만든다. 이 함수는 호출될 때 항상 최신 props와 state를 읽는다.

```tsx
const onConnected = useEffectEvent(() => {
  showNotification(`${nickname}님, 연결되었습니다.`, theme);
});

useEffect(() => {
  const connection = createConnection(roomId);
  connection.on('connected', () => onConnected());
  connection.connect();
  return () => connection.disconnect();
}, [roomId]);
```

아래 데모에서 테마나 닉네임을 바꾸면서 양쪽의 연결 횟수와 WebSocket 로그를 비교한다. 상담 채널을 바꿨을 때는 양쪽 모두 다시 연결되어야 정상이다.

<interactive-demo src="/assets/React/react-19/demos/effect-event.html" title="useEffectEvent" height="660" caption="왼쪽은 닉네임을 한 글자 입력할 때마다 다시 연결된다"></interactive-demo>

실무에서는 다음과 같은 곳에 쓴다.

- 페이지 진입 로그: URL이 바뀔 때만 로그를 보내고, 로그에 담는 장바구니 개수, 사용자 등급은 최신 값만 읽는다
- 웹소켓, 이벤트 구독: 연결은 유지한 채 메시지 처리에 필요한 설정값만 최신으로 읽는다
- 타이머: 간격은 유지한 채 실행할 때마다 최신 상태를 읽는다

<callout title="useEffectEvent 규칙" variant="target">

- effect 안에서만 호출한다. 이벤트 핸들러나 렌더링 중에 호출하지 않는다
- 다른 컴포넌트나 훅에 props로 넘기지 않는다
- 의존성 lint 경고를 없애는 용도로 쓰지 않는다. **effect를 다시 실행해야 하는 값인지**를 먼저 판단하고, 아닌 값을 읽을 때만 쓴다

최신 `eslint-plugin-react-hooks`는 `useEffectEvent`로 만든 함수를 의존성에 넣지 않아도 경고하지 않는다.

</callout>

<br/>

## React 19.2의 나머지 변화

데모로 다루지 않은 19.2의 변화는 다음과 같다.

- **cacheSignal**: Server Component에서 `cache()`로 저장한 값의 수명이 끝났는지 알려 준다. 렌더링이 끝났거나 중단되었을 때 진행 중인 `fetch`를 취소하는 데 쓴다
- **Performance Tracks**: Chrome DevTools의 Performance 탭에 React 전용 트랙(Scheduler, Components)이 추가되어 어떤 우선순위로 어떤 컴포넌트가 렌더링되었는지 볼 수 있다
- **Partial Pre-rendering**: 페이지의 정적인 부분을 미리 렌더링해 CDN에서 보내고, 나머지 동적인 부분은 나중에 이어서 렌더링한다 (`prerender`, `resume` API)
- **SSR에서 Suspense 경계 묶어서 보여 주기**: 서버 렌더링 시 거의 동시에 준비된 Suspense 영역을 한 번에 보여 주어 화면이 여러 번 깜빡이지 않는다
- **useId 접두사 변경**: 생성되는 id의 접두사가 `:r:`에서 `_r_`로 바뀌었다. CSS 선택자나 `view-transition-name`에 그대로 쓸 수 있게 하기 위한 변경이다

같은 시기(2025년 10월)에 React Compiler도 1.0으로 정식 출시되었다. 컴파일러가 빌드 시점에 메모이제이션을 자동으로 넣어 주므로 `useMemo`, `useCallback`, `memo`를 직접 쓸 일이 줄어든다. React 19 기능은 아니지만 함께 도입을 검토할 만하다.

<br/>

## 업그레이드할 때 확인할 것

React 18에서 19로 올릴 때 제거되거나 바뀐 API는 다음과 같다.

| 항목 | 변경 내용 | 대체 방법 |
| --- | --- | --- |
| `ReactDOM.render`, `hydrate` | 제거 | `createRoot`, `hydrateRoot` |
| `unmountComponentAtNode`, `findDOMNode` | 제거 | `root.unmount()`, ref |
| 함수 컴포넌트의 `defaultProps` | 제거 | 구조 분해 기본값 |
| `propTypes` | 검사 제거 | TypeScript |
| 문자열 ref (`ref="input"`) | 제거 | `useRef`, ref 콜백 |
| Legacy Context (`contextTypes`) | 제거 | `createContext` |
| `react-dom/test-utils`의 `act` | 이동 | `react`에서 import |
| `element.ref` | 사용 중단 예정 | `element.props.ref` |
| `forwardRef` | 사용 중단 예정 | ref를 props로 받기 |

TypeScript 타입에도 바뀐 부분이 있다.

- `useRef()`에 인자가 필수가 되었다. `useRef<HTMLDivElement>(null)`처럼 초기값을 넘긴다
- `useRef`가 반환하는 ref는 모두 변경 가능해졌다 (`MutableRefObject` 구분 제거)
- 전역 `JSX` 네임스페이스 대신 `React.JSX`를 쓴다
- ref 콜백의 암묵적 반환이 타입 에러가 된다

대부분은 공식 codemod로 자동 변환할 수 있다.

```bash
npx codemod@latest react/19/migration-recipe
npx types-react-codemod@latest preset-19 ./src
```

사용 중인 라이브러리가 React 19를 지원하는지도 먼저 확인해야 한다. 특히 `forwardRef`나 `element.ref`를 내부에서 쓰는 UI 라이브러리, `defaultProps`에 의존하는 오래된 컴포넌트 라이브러리는 버전을 올려야 하는 경우가 많다.

<br/>

## 정리

| 상황 | 쓰는 기능 |
| --- | --- |
| 폼을 제출하고 서버 검증 결과를 보여 줘야 한다 | `<form action>` + `useActionState` |
| 제출 버튼에 로딩 상태를 보여 줘야 한다 | `useFormStatus` |
| 연타했을 때 요청 순서가 보장되어야 한다 | `useActionState` |
| 서버 응답을 기다리지 않고 화면을 먼저 바꾸고 싶다 | `useOptimistic` |
| 서버에서 시작한 요청 결과를 클라이언트에서 읽어야 한다 | `use(promise)` + `Suspense` |
| 탭을 옮겨도 입력 상태를 유지해야 한다 | `<Activity>` |
| effect가 불필요하게 다시 실행된다 | `useEffectEvent` |
| `forwardRef`로 감싼 컴포넌트가 많다 | ref as prop + codemod |

React 19의 새 기능은 대부분 **상태를 직접 만들지 않아도 되게 하는 방향**으로 추가되었다. 로딩 상태는 Action이, 실패 시 되돌리기는 `useOptimistic`이, 데이터를 기다리는 동안의 화면은 Suspense가 담당한다.

새 프로젝트라면 처음부터 이 기능들을 기준으로 구조를 잡고, 기존 프로젝트라면 폼과 좋아요, 댓글처럼 서버와 주고받는 작은 UI부터 하나씩 바꿔 나가는 것이 부담이 적다.

<br/>

## 참고

<bookmark url="https://react.dev/blog/2024/12/05/react-19"></bookmark>

<bookmark url="https://react.dev/blog/2025/10/01/react-19-2"></bookmark>

<bookmark url="https://react.dev/blog/2024/04/25/react-19-upgrade-guide"></bookmark>
