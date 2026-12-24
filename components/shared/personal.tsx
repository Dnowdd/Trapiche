import { Suspense, type ReactNode } from "react";

type Props<T> = {
  anonymous: T;
  fallback?: ReactNode;
  load: () => Promise<T | null>;
  render: (value: T) => ReactNode;
};

async function Resolved<T>({ anonymous, load, render }: Props<T>) {
  return render((await load()) ?? anonymous);
}

export default function Personal<T>(props: Props<T>) {
  return (
    <Suspense fallback={props.fallback ?? props.render(props.anonymous)}>
      <Resolved {...props} />
    </Suspense>
  );
}
