/** Seconds between two marks of a time scale. Each of them can be said aloud. */
export const steps = [1, 2, 3, 5, 10, 15, 20, 30, 60, 120, 300, 600, 900, 1800, 3600]

/**
 * The times to write below a chart of a whole fight: the start, round steps and the real end.
 * `room` says how many of them fit side by side. The last round one gives way where it would
 * touch the end.
 */
export function timeScale(duration: number, room: number): number[] {
  const most = Math.max(1, Math.min(11, Math.floor(room)))
  const step = steps.find((s) => duration / s <= most) ?? Math.ceil(duration / most / 3600) * 3600
  const times = [0]
  for (let t = step; duration - t >= (0.9 * duration) / room; t += step) times.push(t)
  return [...times, duration]
}
