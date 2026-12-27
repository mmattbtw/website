// Compact representation shared by the prerenderer and the chart controls.
export type Reading = [
  time: number,
  range: number,
  fuel: number,
  gallons: number,
  odometer: number,
];

export const metrics = [
  { label: "fuel level", field: 2, unit: "%" },
  { label: "odometer", field: 4, unit: "mi" },
  { label: "est. range", field: 1, unit: "mi" },
] as const;

export const pageSize = 20;
export const width = 800;
export const height = 220;
const short = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const full = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export const number = (value: number, digits = 0) =>
  value.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });

export function cells([time, range, fuel, gallons, odometer]: Reading) {
  return [
    full.format(time),
    number(fuel) + "%",
    number(gallons, 2) + " gal",
    number(range) + " mi",
    number(odometer) + " mi",
  ];
}

export function chart(readings: Reading[], index: number) {
  const metric = metrics[index];
  const first = readings[0][0];
  const last = readings[readings.length - 1][0];
  const span = Math.max(1, last - first);
  // Match the original graph's 400 evenly sampled readings plus the final observation.
  const count = Math.min(401, readings.length);
  const step = readings.length / 400;

  const points = Array.from({ length: count }, (_, i) => {
    const row =
      i === count - 1
        ? readings[readings.length - 1]
        : readings[step > 1 ? Math.floor(i * step) : i];

    return {
      x: ((row[0] - first) * width) / span,
      value: row[metric.field],
      date: full.format(row[0]),
    };
  });

  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const scale = (height - 8) / Math.max(1, Math.max(...values) - low);

  const line = points
    .map(
      ({ x, value }, i) =>
        (i ? "L" : "M") + x.toFixed(1) + "," + (height - 4 - (value - low) * scale).toFixed(1),
    )
    .join("");

  const start = short.format(first);
  const end = short.format(last);

  return {
    points,
    line,
    area: line + `L${width},${height}L0,${height}Z`,
    start,
    end,
    label: metric.label + " from " + start + " to " + end,
    unit: metric.unit,
  };
}
