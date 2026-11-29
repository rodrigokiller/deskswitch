export function settledInput(first: number | null, reacquired: number | null, last: number | null, requested: number): last is 15 | 17 {
  if (last !== 15 && last !== 17) return false;
  if (first !== null && first !== 15 && first !== 17) return false;
  return last === reacquired && !(first === requested && last !== requested);
}
