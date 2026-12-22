/**
 * Cache en mémoire à échéance stricte, par clé ; un échec n'est pas gardé.
 *
 * À préférer à `unstable_cache` pour un contrôle d'accès : passé le délai,
 * celui-ci rend encore une fois l'ancienne valeur, quel que soit son âge.
 */
export function ttlCache<T>(
  load: (key: string) => Promise<T>,
  ttlMs: number,
  now: () => number = Date.now,
): (key: string) => Promise<T> {
  const entries = new Map<string, { value: Promise<T>; expires: number }>();

  return (key) => {
    const time = now();
    for (const [k, entry] of entries) {
      if (entry.expires <= time) entries.delete(k);
    }
    const known = entries.get(key);
    if (known) return known.value;

    const entry = { value: load(key), expires: time + ttlMs };
    entries.set(key, entry);
    entry.value.catch(() => {
      if (entries.get(key) === entry) entries.delete(key);
    });
    return entry.value;
  };
}
