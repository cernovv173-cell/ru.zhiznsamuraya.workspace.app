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

export const currentAndroidRelease: AndroidRelease | null = null;
