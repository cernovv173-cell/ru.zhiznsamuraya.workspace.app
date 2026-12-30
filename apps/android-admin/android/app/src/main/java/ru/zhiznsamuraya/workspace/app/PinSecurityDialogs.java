package ru.zhiznsamuraya.workspace.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.drawable.GradientDrawable;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;

final class PinSecurityDialogs {
    private final Activity activity;
    private final AppSettings settings;
    private final ThemePalette palette;

    PinSecurityDialogs(Activity activity, AppSettings settings, ThemePalette palette) {
        this.activity = activity;
        this.settings = settings;
        this.palette = palette;
    }

    void requestCurrentPin(Runnable onSuccess) {
        long remaining = settings.getPinLockoutRemainingMillis(System.currentTimeMillis());
        if (remaining > 0L) {
            Toast.makeText(activity, "Попробуйте снова через " + secondsText(remaining) + ".", Toast.LENGTH_LONG).show();
            return;
        }
        EditText input = pinInputField("Текущий PIN-код");
        AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("Подтвердите PIN-код")
            .setView(dialogFieldContainer(input))
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Продолжить", null)
            .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            long now = System.currentTimeMillis();
            long lockout = settings.getPinLockoutRemainingMillis(now);
            if (lockout > 0L) {
                input.setError("Подождите " + secondsText(lockout) + ".");
                return;
            }
            try {
                if (settings.verifyPin(input.getText().toString())) {
                    settings.clearPinFailureCount();
                    dialog.dismiss();
                    onSuccess.run();
                    return;
                }
            } catch (RuntimeException exception) {
                input.setError("Не удалось проверить PIN-код.");
                return;
            }
            lockout = settings.recordFailedPinAttempt(now);
            input.setError(lockout > 0L
                ? "Слишком много ошибок. Подождите " + secondsText(lockout) + "."
                : "Неверный PIN-код.");
        }));
        dialog.show();
        showKeyboard(dialog, input);
    }

    void showNewPinDialog(Runnable onSaved) {
        EditText newPin = pinInputField("Новый PIN-код");
        EditText confirmPin = pinInputField("Повторите PIN-код");
        LinearLayout fields = dialogFieldContainer(newPin);
        LinearLayout.LayoutParams confirmParams = new LinearLayout.LayoutParams(-1, dp(54));
        confirmParams.topMargin = dp(10);
        fields.addView(confirmPin, confirmParams);
        AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("Изменить PIN-код")
            .setView(fields)
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить", null)
            .create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String first = newPin.getText().toString();
            String second = confirmPin.getText().toString();
            if (!first.matches("[0-9]{4,8}")) {
                newPin.setError("Введите от 4 до 8 цифр.");
                return;
            }
            if (!first.equals(second)) {
                confirmPin.setError("Коды не совпадают.");
                return;
            }
            try {
                settings.savePin(first);
                dialog.dismiss();
                Toast.makeText(activity, "PIN-код изменён", Toast.LENGTH_SHORT).show();
                onSaved.run();
            } catch (RuntimeException exception) {
                newPin.setError("Не удалось сохранить код.");
            }
        }));
        dialog.show();
        showKeyboard(dialog, newPin);
    }

    void confirmDisablePin(Runnable onDisabled) {
        new AlertDialog.Builder(activity)
            .setTitle("Отключить PIN-код?")
            .setMessage("Приложение больше не будет просить локальный код при открытии. "
                + "Вход на сайт по-прежнему защищён его учётной записью.")
            .setNegativeButton("Оставить включённым", null)
            .setPositiveButton("Отключить", (dialog, which) -> {
                settings.clearPin();
                onDisabled.run();
            })
            .show();
    }

    private EditText pinInputField(String hint) {
        EditText input = new EditText(activity);
        input.setSingleLine(true);
        input.setHint(hint);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        input.setFilters(new InputFilter[] {new InputFilter.LengthFilter(8)});
        input.setTextSize(17);
        input.setTextColor(palette.text);
        input.setHintTextColor(palette.muted);
        input.setGravity(Gravity.CENTER);
        input.setPadding(dp(12), 0, dp(12), 0);
        input.setBackground(dialogFieldBackground());
        return input;
    }

    private LinearLayout dialogFieldContainer(EditText input) {
        LinearLayout container = new LinearLayout(activity);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(dp(24), dp(8), dp(24), dp(4));
        container.addView(input, new LinearLayout.LayoutParams(-1, dp(54)));
        return container;
    }

    private GradientDrawable dialogFieldBackground() {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(palette.raised);
        shape.setCornerRadius(dp(12));
        shape.setStroke(dp(1), palette.border);
        return shape;
    }

    private void showKeyboard(AlertDialog dialog, View input) {
        input.requestFocus();
        if (dialog.getWindow() != null) {
            dialog.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);
        }
    }

    private int dp(int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }

    private String secondsText(long millis) {
        return Math.max(1L, (millis + 999L) / 1000L) + " сек.";
    }
}
