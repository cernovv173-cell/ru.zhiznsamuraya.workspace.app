package ru.zhiznsamuraya.workspace.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import java.util.Calendar;

final class AdminNotifications {
    static final String TASK_CHANNEL = "samurai_task_reminders";
    static final String SYNC_CHANNEL = "samurai_sync_alerts";
    static final String EVENT_CHANNEL = "samurai_workspace_events";
    private static final int TASK_ALARM_ID = 4101;
    private static final int SYNC_NOTIFICATION_ID = 4102;
    private static final int TASK_NOTIFICATION_ID = 4103;
    private static final int EVENT_NOTIFICATION_ID = 4104;

    private AdminNotifications() { }

    static boolean canNotify(Context context) {
        return Build.VERSION.SDK_INT < 33
            || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        if (manager.getNotificationChannel(TASK_CHANNEL) == null) {
            manager.createNotificationChannel(new NotificationChannel(
                TASK_CHANNEL, "Напоминания о задачах", NotificationManager.IMPORTANCE_DEFAULT));
        }
        if (manager.getNotificationChannel(SYNC_CHANNEL) == null) {
            NotificationChannel channel = new NotificationChannel(
                SYNC_CHANNEL, "Синхронизация", NotificationManager.IMPORTANCE_DEFAULT);
            manager.createNotificationChannel(channel);
        }
        if (manager.getNotificationChannel(EVENT_CHANNEL) == null) {
            manager.createNotificationChannel(new NotificationChannel(
                EVENT_CHANNEL, "Изменения рабочей зоны", NotificationManager.IMPORTANCE_DEFAULT));
        }
    }

    static void scheduleDailyTaskReminder(Context context, AppSettings settings) {
        if (!settings.areTaskRemindersEnabled()) {
            cancelDailyTaskReminder(context);
            return;
        }
        Intent intent = new Intent(context, DailyTaskReminderReceiver.class);
        PendingIntent pending = PendingIntent.getBroadcast(context, TASK_ALARM_ID, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager == null) return;
        Calendar next = Calendar.getInstance();
        next.set(Calendar.HOUR_OF_DAY, settings.getReminderHour());
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (next.getTimeInMillis() <= System.currentTimeMillis()) next.add(Calendar.DAY_OF_YEAR, 1);
        manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), pending);
    }

    static void cancelDailyTaskReminder(Context context) {
        Intent intent = new Intent(context, DailyTaskReminderReceiver.class);
        PendingIntent pending = PendingIntent.getBroadcast(context, TASK_ALARM_ID, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (manager != null) manager.cancel(pending);
        pending.cancel();
    }

    static void showTaskReminder(Context context, int overdueCount, int dueTodayCount) {
        if (!canNotify(context) || (overdueCount == 0 && dueTodayCount == 0)) return;
        ensureChannels(context);
        String summary = overdueCount > 0 && dueTodayCount > 0
            ? "Есть просроченные задачи и дела на сегодня."
            : overdueCount > 0 ? "Есть задачи с прошедшим сроком." : "Есть задачи со сроком на сегодня.";
        show(context, TASK_CHANNEL, TASK_NOTIFICATION_ID, "Жизнь самурая", summary);
    }

    static void showSyncIssue(Context context) {
        if (!canNotify(context)) return;
        ensureChannels(context);
        show(context, SYNC_CHANNEL, SYNC_NOTIFICATION_ID,
            "Проверьте синхронизацию", "Откройте приложение: запрос мог не завершиться, и его результат нужно сверить с сайтом.");
    }

    static void showWorkspaceEvents(Context context, int newTasks, int changedDeadlines, int changedApprovals) {
        if (!canNotify(context) || (newTasks == 0 && changedDeadlines == 0 && changedApprovals == 0)) return;
        ensureChannels(context);
        StringBuilder summary = new StringBuilder();
        if (newTasks > 0) summary.append("Новых задач: ").append(newTasks);
        if (changedDeadlines > 0) appendEvent(summary, "Изменились сроки: " + changedDeadlines);
        if (changedApprovals > 0) appendEvent(summary, "Изменения согласований: " + changedApprovals);
        show(context, EVENT_CHANNEL, EVENT_NOTIFICATION_ID, "Обновления рабочей зоны", summary.toString());
    }

    private static void appendEvent(StringBuilder summary, String text) {
        if (summary.length() > 0) summary.append(" · ");
        summary.append(text);
    }

    private static void show(Context context, String channel, int id, String title, String text) {
        Intent open = new Intent(context, NativeAdminActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(context, id, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, channel)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(content)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);
        try { NotificationManagerCompat.from(context).notify(id, notification.build()); }
        catch (SecurityException ignored) { }
    }
}
