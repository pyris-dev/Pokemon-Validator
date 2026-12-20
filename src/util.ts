import { ToastColors } from "./const";
import { appDataRoamingPath, fs } from "./runtime";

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
    distance: levenshtein(target, str)
  }));

  distances.sort((a, b) => a.distance - b.distance);

  return distances.slice(0, count);
}

/**
 * Read a file and return its content as a string.
 * @param filePath The path to the file.
 * @returns The content of the file as a string.
 */
export function readFile(filePath: string): string {
  if (filePath.includes("%APPDATA%"))
    filePath = filePath.replace("%APPDATA%", appDataRoamingPath);
  return fs.readFileSync(filePath, "utf-8");
}

/**
 * Write data to a file, creating any necessary directories.
 * @param filePath The path to the file.
 * @param data The data to write to the file.
 */
export function writeFileSafe(filePath: string, data: any) {
  if (filePath.includes("%APPDATA%"))
    filePath = filePath.replace("%APPDATA%", appDataRoamingPath);
  const dir = PathModule.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(filePath, data);
}

/**
 * Check if a file exists.
 * @param filePath The path to the file.
 * @returns True if the file exists, false otherwise.
 */
export function exists(filePath: string): boolean {
  if (filePath.includes("%APPDATA%"))
    filePath = filePath.replace("%APPDATA%", appDataRoamingPath);
  return fs.existsSync(filePath);
}

/**
 * Show a toast notification using Blockbench's API.
 * @param text The text to display in the toast.
 * @param color The color of the toast notification.
 */
export function showToast(
  text: string,
  color: string | ToastColors = ToastColors.Success,
  options?: Omit<ToastNotificationOptions, "text" | "color">
) {
  Blockbench.showToastNotification({ text, color, expire: 10000, ...options });
}

/**
 * Join multiple path segments into a single path.
 * @param parts The path segments to join.
 * @returns The joined path.
 */
export function pathJoin(...parts: string[]) {
  return parts.join("/").replace(/\\/g, "/");
}
