export const metrics = {
  taskDuration: {
    label: "Task Duration",
    unit: "ms",
    description: "Combined duration of all tasks performed by the browser.",
  },
  layoutDuration: {
    label: "Layout Duration",
    unit: "ms",
    description: "Combined durations of all page layouts.",
  },
  recalcStyleDuration: {
    label: "Style Recalculation Duration",
    unit: "ms",
    description: "Combined duration of all page style recalculations.",
  },
  scriptDuration: {
    label: "Script Duration",
    unit: "ms",
    description: "Combined duration of JavaScript execution.",
  },
  jsHeapUsedSize: {
    label: "JS Heap Used Size",
    unit: "MB",
    description: "Used JavaScript heap size.",
  },
  pageLoadDuration: {
    label: "Page Load Duration",
    unit: "ms",
    description:
      "PerformanceNavigationTiming.loadEventEnd - PerformanceEntry.startTime",
  },
  subResourcesDuration: {
    label: "Sub Resources Duration",
    unit: "ms",
    description:
      "PerformanceNavigationTiming.loadEventEnd - PerformanceNavigationTiming.domContentLoadedEventEnd",
  },
};

export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];

export function averageMetrics(samples: Record<Metric, number>[]) {
  if (!samples.length) throw new Error("Expected at least one measurement.");
  const average = { ...samples[0] };
  for (const key of metricKeys) {
    average[key] =
      samples.reduce((sum, reading) => sum + reading[key], 0) / samples.length;
    if (!Number.isFinite(average[key]))
      throw new Error(`Missing measurement: ${key}`);
  }
  return average;
}
