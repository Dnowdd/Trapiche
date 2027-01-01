export const longestWord = (title: string) =>
  Math.max(1, ...title.split(/[\s-]+/).map((word) => word.length));
