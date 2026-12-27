/**
 * Current internal Android build offered on the workspace "Приложение" page.
 *
 * The APK itself lives in the project's managed object storage, never in Git.
 * After uploading a new build, replace this record in the same commit as any
 * app changes it contains. See README.md → «Мобильное приложение».
 */
export type AndroidRelease = {
  readonly version: string;
  readonly buildNumber: number;
  readonly packageName: string;
  readonly fileName: string;
  readonly storageObjectId: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly minAndroidVersion: string;
  readonly builtAt: string;
};

export const currentAndroidRelease: AndroidRelease | null = {
  version: "1.1.0",
  buildNumber: 2,
  packageName: "ru.zhiznsamuraya.workspace.app",
  fileName: "zhizn-samuraya-1.1.0.apk",
  storageObjectId: "93fa0137-63e5-480d-a2a7-8b62c9d6e8f0",
  sizeBytes: 113794484,
  sha256: "99a13d2503d585d5edf121dc5c33208af046d9e6272d1e2d5a37abe68d3f824d",
  minAndroidVersion: "7.0",
  builtAt: "2026-12-26T22:08:30.859Z",
};
