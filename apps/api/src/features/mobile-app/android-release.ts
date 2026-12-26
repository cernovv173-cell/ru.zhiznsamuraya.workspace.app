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
  version: "1.0.0",
  buildNumber: 1,
  packageName: "ru.zhiznsamuraya.workspace.app",
  fileName: "zhizn-samuraya-1.0.0.apk",
  storageObjectId: "6de8919a-399a-4c79-a6b6-1dc914cb70e0",
  sizeBytes: 113128313,
  sha256: "56f1ef1b06b34c98049ff6f2060a7fb1fb27268bc405eee2730ea449911f9cee",
  minAndroidVersion: "7.0",
  builtAt: "2026-12-26T17:09:35.731Z",
};
