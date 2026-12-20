/**
 * Runtime module to manage runtime access to Node.js modules and environment paths.
 */
import type fsType from "fs";
import type processType from "process";

/**
 * Variables to store the Node.js modules.
 */
export let fs: typeof fsType;
export let process: typeof processType;

/**
 * Variable to store the AppData Roaming path.
 */
export let appDataRoamingPath: string;

/**
 * Get And set the file system module.
 */
export function setFs(value: typeof fsType) {
  fs = value;
}

/**
 * Get And set the process module.
 */
export function setProcess(value: typeof processType) {
  process = value;
  appDataRoamingPath = process.env.APPDATA || "";
}
