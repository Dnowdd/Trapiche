import { MAX_TOOL_OUTPUT_CHARS } from "./config";

export async function inOrder<T, R>(
  items: T[],
  concurrency: number,
  run: (item: T, index: number) => Promise<R>,
) {
  const results = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await run(items[index], index);
      }
    }),
  );
  return results;
}

export function fitOutput(output: unknown, max = MAX_TOOL_OUTPUT_CHARS) {
  let json = JSON.stringify(output) ?? "null";
  if (json.length <= max) return json;
  const fitted: Record<string, unknown> = {
    ...(output as Record<string, unknown>),
    truncated: true,
  };
  while (json.length > max) {
    const longest = Object.entries(fitted)
      .filter((e): e is [string, unknown[]] => Array.isArray(e[1]))
      .filter(([, list]) => list.length > 0)
      .map(([key, list]) => ({ key, list, size: JSON.stringify(list).length }))
      .sort((a, b) => b.size - a.size)[0];
    if (!longest)
      return JSON.stringify({
        truncated: true,
        partial: json.slice(0, Math.floor(max / 3)),
      });
    fitted[longest.key] = longest.list.slice(
      0,
      Math.floor(longest.list.length * 0.8),
    );
    json = JSON.stringify(fitted);
  }
  return json;
}
