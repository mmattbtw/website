import { chart, metrics, number, pageSize, cells, width, type Reading } from "../lib/history";

export function mountHistory(root: HTMLElement, readings: Reading[]) {
  const svg = root.querySelector("svg")!;
  const marker = svg.querySelector("line")!;
  const value = root.querySelector("[data-value]")!;
  const date = root.querySelector("[data-date]")!;
  const tabs = root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
  let series = chart(readings, 0);

  function inspect(point = series.points[series.points.length - 1], hover = false) {
    value.textContent = number(point.value);
    date.textContent = point.date;
    marker.setAttribute("visibility", hover ? "visible" : "hidden");
    marker.setAttribute("x1", String(point.x));
    marker.setAttribute("x2", String(point.x));
  }

  tabs.forEach((button, i) => {
    button.onclick = () => {
      series = chart(readings, i);
      tabs.forEach((tab) => tab.setAttribute("aria-selected", String(tab === button)));
      svg.setAttribute("aria-label", series.label);
      svg.querySelector("[data-area]")!.setAttribute("d", series.area);
      svg.querySelector("[data-line]")!.setAttribute("d", series.line);
      root.querySelector("[data-unit]")!.textContent = series.unit;
      inspect();
    };

    button.onkeydown = (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;

      const next =
        tabs[(i + (event.key === "ArrowRight" ? 1 : -1) + metrics.length) % metrics.length];

      next.focus();
      next.click();
    };
  });

  // The path only changes on tab selection. Pointer movement updates the cursor and caption.
  svg.onpointermove = (event) => {
    const box = svg.getBoundingClientRect();
    const x = ((event.clientX - box.left) * width) / box.width;
    let closest = series.points[0];

    for (const point of series.points) {
      if (Math.abs(point.x - x) < Math.abs(closest.x - x)) closest = point;

      if (point.x > x) break;
    }

    inspect(closest, true);
  };

  svg.onpointerleave = () => inspect();
  svg.onpointercancel = () => inspect();
  // The prerendered labels use the build machine's timezone.
  svg.setAttribute("aria-label", series.label);
  root.querySelector("[data-start]")!.textContent = series.start;
  root.querySelector("[data-end]")!.textContent = series.end;
  inspect();

  const sort = root.querySelector<HTMLButtonElement>("[data-sort]")!;
  const previous = root.querySelector<HTMLButtonElement>('[data-page="previous"]')!;
  const next = root.querySelector<HTMLButtonElement>('[data-page="next"]')!;
  const body = root.querySelector("tbody")!;
  const template = body.rows[0];
  let newest = true;

  function render(page: number) {
    const start = page * pageSize;
    const end = Math.min(start + pageSize, readings.length);
    const fragment = document.createDocumentFragment();

    for (let i = start; i < end; i++) {
      const row = template.cloneNode(true);

      if (!(row instanceof HTMLTableRowElement)) continue;

      cells(readings[newest ? readings.length - 1 - i : i]).forEach((text, column) => {
        row.cells[column].textContent = text;
      });
      fragment.append(row);
    }

    body.replaceChildren(fragment);
    root.querySelector("[data-range]")!.textContent =
      start + 1 + "–" + end + " of " + readings.length;
    previous.disabled = start === 0;
    next.disabled = end === readings.length;
    previous.onclick = () => render(page - 1);
    next.onclick = () => render(page + 1);
  }

  sort.onclick = () => {
    newest = !newest;
    sort.textContent = newest ? "date ↓" : "date ↑";
    sort.closest("th")?.setAttribute("aria-sort", newest ? "descending" : "ascending");
    render(0);
  };

  render(0);
}
