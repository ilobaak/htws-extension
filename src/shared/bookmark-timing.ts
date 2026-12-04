export type BookmarkTimingMark = (stage: string) => void;

export interface BookmarkTiming {
  stage: string;
  ms: number;
}

export function startBookmarkTiming(start = performance.now()): {
  mark: BookmarkTimingMark;
  stages: BookmarkTiming[];
} {
  const stages: BookmarkTiming[] = [];
  return {
    stages,
    mark(stage) {
      stages.push({ stage, ms: Math.round(performance.now() - start) });
    },
  };
}
