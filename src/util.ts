/**
 * Calculate the Levenshtein distance between two strings.
 * @param a The first string.
 * @param b The second string.
 * @returns The Levenshtein distance between the two strings.
 */
function levenshtein(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b[i - 1] === a[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j] + 1 // deletion
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Find the closest strings to a target string from a list.
 * @param target The target string to compare against.
 * @param list The list of strings to search.
 * @param count The number of closest strings to return.
 * @returns An array of objects containing the closest strings and their distances.
 */
export function findClosestStrings(
  target: string,
  list: string[],
  count: number = 1
): { string: string; distance: number }[] {
  const distances = list.map((str) => ({
    string: str,
    distance: levenshtein(target, str),
  }));

  distances.sort((a, b) => a.distance - b.distance);

  return distances.slice(0, count);
}

/**
 * Write a file safely, creating directories as needed.
 * @param path The path to the file.
 * @param data The data to write to the file.
 */
export function writeFileSafe(path: string, data: any) {
  const dir = path.substring(0, path.lastIndexOf("/"));
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path, data);
}
