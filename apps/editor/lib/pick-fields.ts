/** A shallow projection that preserves references for unchanged fields. */
export function pickFields<T, K extends keyof T>(source: T, keys: readonly K[]): Pick<T, K> {
  const fields = {} as Pick<T, K>;
  for (const key of keys) fields[key] = source[key];
  return fields;
}
