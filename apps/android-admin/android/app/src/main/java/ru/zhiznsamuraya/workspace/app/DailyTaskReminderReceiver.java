package ru.zhiznsamuraya.workspace.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONObject;

/** Posts a privacy-preserving reminder from the encrypted last-known workspace snapshot. */
public final class DailyTaskReminderReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        AppSettings settings = new AppSettings(context);
        if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) {
            AdminNotifications.scheduleDailyTaskReminder(context, settings);
            return;
        }
        try {
            if (settings.areTaskRemindersEnabled()) {
                WorkspaceOfflineStore store = new WorkspaceOfflineStore(context);
                JSONObject workspace = store.cached("/api/workspace");
                if (workspace != null) {
                    int overdue = 0;
                    int today = 0;
                    LocalDate current = LocalDate.now(java.time.ZoneId.of("Europe/Moscow"));
                    JSONArray projects = workspace.optJSONArray("projects");
                    if (projects != null) {
                        for (int i = 0; i < projects.length(); i++) {
                            JSONObject project = projects.optJSONObject(i);
                            JSONArray tasks = project == null ? null : project.optJSONArray("tasks");
                            if (tasks == null) continue;
                            for (int j = 0; j < tasks.length(); j++) {
                                JSONObject task = tasks.optJSONObject(j);
                                if (task == null || "DONE".equals(task.optString("status"))) continue;
                                String due = task.optString("dueAt", "");
                                if (due.length() < 10) continue;
                                LocalDate date = LocalDate.parse(due.substring(0, 10));
                                if (date.isBefore(current)) overdue++;
                                else if (date.equals(current)) today++;
                            }
                        }
                    }
                    AdminNotifications.showTaskReminder(context, overdue, today);
                }
            }
        } catch (Exception ignored) {
            // A malformed or stale local snapshot should never crash the system receiver.
        } finally {
            AdminNotifications.scheduleDailyTaskReminder(context, settings);
        }
    }
}
