// The one way the app shows an RPC result: a skeleton while it loads, the shared error state if it
// fails with nothing to show, and the sign-in page if the session has run out.
import { WarningCircleIcon } from "@phosphor-icons/react";
import { Navigate } from "@tanstack/react-router";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { ReactNode } from "react";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty.tsx";
import { Skeleton } from "#/components/ui/skeleton.tsx";
import { failureTag, shownValue } from "#/lib/rpc.ts";
import { m } from "#/paraglide/messages.js";

export function ResultView<A, E>(props: {
  readonly result: AsyncResult.AsyncResult<A, E>;
  readonly children: (value: A) => ReactNode;
}) {
  const { result } = props;
  const shown = shownValue(result);
  if (Option.isSome(shown)) {
    return props.children(shown.value);
  }
  // A refetch keeps the previous failure while it runs: after signing in, the session still reads
  // `Unauthorized` until the new answer arrives, so wait for it rather than redirect.
  if (AsyncResult.isFailure(result) && !result.waiting) {
    if (failureTag(result) === "Unauthorized") {
      return <Navigate to="/login" />;
    }
    return <ErrorState />;
  }
  return <LoadingState />;
}

export function LoadingState() {
  return (
    <div className="flex flex-col gap-3" aria-busy="true">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-24 w-full" />
    </div>
  );
}

export function ErrorState() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <WarningCircleIcon />
        </EmptyMedia>
        <EmptyTitle>{m.error_title()}</EmptyTitle>
        <EmptyDescription>{m.error_description()}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}
