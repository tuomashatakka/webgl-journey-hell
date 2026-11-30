// The envelope of a series over a run of its samples: per column, the least and
// the greatest value the column covers. A column keeps the extremes of its
// share of the samples, so a one-step spike survives however many samples a
// column stands for, which is why both the sweep page and the live overlay draw
// envelopes rather than a decimated line.

/**
 * Writes, for each of `columns` equal shares of values[from..to), the min into
 * `lo` and the max into `hi`. Every column covers at least one sample, so with
 * from < to none is left empty; with from >= to nothing is written (the caller
 * has nothing to draw). `lo` and `hi` need `columns` entries.
 */
export function envelope (values: ArrayLike<number>, from: number, to: number, columns: number, lo: Float64Array | number[], hi: Float64Array | number[]): void {
  const n = to - from
  if (n <= 0)
    return

  for (let c = 0; c < columns; c++) {
    const i0 = Math.floor(c * n / columns)
    const i1 = Math.max(i0 + 1, Math.floor((c + 1) * n / columns))
    let min  = Infinity
    let max  = -Infinity
    for (let i = i0; i < i1 && i < n; i++) {
      const v = values[from + i]
      if (v < min)
        min = v
      if (v > max)
        max = v
    }
    lo[c] = min
    hi[c] = max
  }
}
