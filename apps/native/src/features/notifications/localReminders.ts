import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { WorkspaceData } from "@/features/workspace/types";

const REMINDERS_KEY = "samurai.native.reminders";
const REMINDER_SOURCE = "samurai-reminder";
const CHANNEL_ID = "samurai-workspace-reminders";
const MAX_SCHEDULED = 40;

export type ReminderItem = { title: string; body: string; date: Date };

const asLocalMorning = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  date.setHours(9, 0, 0, 0);
  return date.getTime() > Date.now() ? date : null;
};

export const getReminderItems = (workspace: WorkspaceData): ReminderItem[] => {
  const items: ReminderItem[] = [];
  for (const project of workspace.projects) {
    if (project.status === "COMPLETED") continue;
    for (const task of project.tasks) {
      if (task.status === "DONE") continue;
      const date = asLocalMorning(task.dueAt);
      if (date)
        items.push({ title: "Срок задачи", body: `${task.title} · ${project.title}`, date });
    }
    const nextActionDate = asLocalMorning(project.nextActionAt);
    if (nextActionDate && project.nextAction) {
      items.push({
        title: "Следующий шаг по проекту",
        body: `${project.nextAction} · ${project.title}`,
        date: nextActionDate,
      });
    }
    const deadlineDate = asLocalMorning(project.deadlineAt);
    if (deadlineDate)
      items.push({ title: "Срок проекта", body: project.title, date: deadlineDate });
    for (const renewal of project.renewals) {
      const date = asLocalMorning(renewal.renewalAt);
      if (date)
        items.push({ title: "Скоро продление", body: `${renewal.title} · ${project.title}`, date });
    }
  }
  for (const client of workspace.clients) {
    const date = asLocalMorning(client.nextContactAt);
    if (date && client.nextContactAction) {
      items.push({
        title: "Связаться с клиентом",
        body: `${client.name}: ${client.nextContactAction}`,
        date,
      });
    }
  }
  return items.sort((a, b) => a.date.getTime() - b.date.getTime()).slice(0, MAX_SCHEDULED);
};

export const isLocalReminderEnabled = async () => {
  if (Platform.OS === "web") return false;
  return (await SecureStore.getItemAsync(REMINDERS_KEY)) === "enabled";
};

const appScheduledNotifications = async () => {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter((item) => item.content.data?.source === REMINDER_SOURCE);
};

export const clearLocalReminders = async () => {
  if (Platform.OS === "web") return;
  const existing = await appScheduledNotifications();
  await Promise.all(
    existing.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
  await SecureStore.setItemAsync(REMINDERS_KEY, "disabled");
};

const ensurePermission = async () => {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Напоминания о проектах",
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 180, 100, 180],
      lightColor: "#A3483B",
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
};

export const scheduleLocalReminders = async (workspace: WorkspaceData) => {
  if (Platform.OS === "web")
    throw new Error("Напоминания доступны в установленном приложении Android или iPhone.");
  if (!(await ensurePermission()))
    throw new Error("Уведомления запрещены в настройках устройства. Разрешите их и повторите.");
  const existing = await appScheduledNotifications();
  await Promise.all(
    existing.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
  const items = getReminderItems(workspace);
  for (const item of items) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: item.title,
        body: item.body,
        data: { source: REMINDER_SOURCE },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.date,
        channelId: CHANNEL_ID,
      },
    });
  }
  await SecureStore.setItemAsync(REMINDERS_KEY, "enabled");
  return items.length;
};

export const refreshLocalReminders = async (workspace: WorkspaceData) => {
  if (Platform.OS === "web" || !(await isLocalReminderEnabled())) return;
  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    await clearLocalReminders();
    return;
  }
  const existing = await appScheduledNotifications();
  await Promise.all(
    existing.map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
  const items = getReminderItems(workspace);
  for (const item of items) {
    await Notifications.scheduleNotificationAsync({
      content: { title: item.title, body: item.body, data: { source: REMINDER_SOURCE } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.date,
        channelId: CHANNEL_ID,
      },
    });
  }
};

export const remindersAvailableNatively = Platform.OS !== "web";
