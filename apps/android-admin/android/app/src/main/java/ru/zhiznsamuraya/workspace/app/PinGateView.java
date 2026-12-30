package ru.zhiznsamuraya.workspace.app;

import android.app.Activity;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.Color;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

final class PinGateView extends ScrollView {
    interface Listener {
        void onPinSubmitted(String pin, String confirmation);
        void onBiometricRequested();
    }

    private final ThemePalette palette;
    private final EditText pinInput;
    private final EditText confirmationInput;
    private final TextView status;
    private final Listener listener;

    PinGateView(
        Activity activity,
        ThemePalette palette,
        boolean setupMode,
        boolean showBiometric,
        Listener listener
    ) {
        super(activity);
        this.palette = palette;
        this.listener = listener;
        setFillViewport(true);
        setBackgroundColor(palette.background);
        setVerticalScrollBarEnabled(false);

        LinearLayout page = new LinearLayout(activity);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setGravity(Gravity.CENTER_HORIZONTAL);
        int side = dp(activity, 28);
        page.setPadding(side, dp(activity, 44), side, dp(activity, 36));
        addView(page, new LayoutParams(-1, -2));

        TextView mark = new TextView(activity);
        mark.setText("◆");
        mark.setTextColor(palette.accent);
        mark.setTextSize(28);
        mark.setTypeface(Typeface.SERIF, Typeface.BOLD);
        mark.setGravity(Gravity.CENTER);
        mark.setBackground(background(palette.selected, palette.border, dp(activity, 30), dp(activity, 1)));
        page.addView(mark, new LinearLayout.LayoutParams(dp(activity, 58), dp(activity, 58)));

        TextView heading = new TextView(activity);
        heading.setText(setupMode ? "Создайте PIN-код" : "Защита входа");
        heading.setTextColor(palette.text);
        heading.setTextSize(26);
        heading.setTypeface(Typeface.SERIF, Typeface.BOLD);
        heading.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams headingParams = new LinearLayout.LayoutParams(-1, -2);
        headingParams.topMargin = dp(activity, 12);
        page.addView(heading, headingParams);

        TextView detail = new TextView(activity);
        detail.setText(setupMode
            ? "Задайте код из 4–8 цифр. Он хранится только на этом устройстве."
            : "Введите PIN-код, чтобы открыть рабочую зону.");
        detail.setTextColor(palette.muted);
        detail.setTextSize(15);
        detail.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams detailParams = new LinearLayout.LayoutParams(-1, -2);
        detailParams.topMargin = dp(activity, 10);
        detailParams.bottomMargin = dp(activity, 26);
        page.addView(detail, detailParams);

        pinInput = pinField(activity, setupMode ? "Новый PIN-код" : "PIN-код");
        page.addView(pinInput, fieldParams(activity));
        confirmationInput = setupMode ? pinField(activity, "Повторите PIN-код") : null;
        if (confirmationInput != null) {
            LinearLayout.LayoutParams confirmParams = fieldParams(activity);
            confirmParams.topMargin = dp(activity, 10);
            page.addView(confirmationInput, confirmParams);
        }

        status = new TextView(activity);
        status.setTextColor(palette.danger);
        status.setTextSize(14);
        status.setGravity(Gravity.CENTER);
        status.setMinHeight(dp(activity, 42));
        LinearLayout.LayoutParams statusParams = new LinearLayout.LayoutParams(-1, -2);
        statusParams.topMargin = dp(activity, 8);
        page.addView(status, statusParams);

        Button submit = button(activity, setupMode ? "Сохранить PIN-код" : "Разблокировать", palette.accent);
        LinearLayout.LayoutParams submitParams = new LinearLayout.LayoutParams(-1, dp(activity, 54));
        submitParams.topMargin = dp(activity, 8);
        page.addView(submit, submitParams);
        submit.setOnClickListener(view -> submit());

        if (showBiometric && !setupMode) {
            Button biometric = button(activity, "Разблокировать биометрией", palette.raised);
            biometric.setTextColor(palette.text);
            biometric.setBackground(background(palette.raised, palette.border, dp(activity, 16), dp(activity, 1)));
            LinearLayout.LayoutParams biometricParams = new LinearLayout.LayoutParams(-1, dp(activity, 54));
            biometricParams.topMargin = dp(activity, 10);
            page.addView(biometric, biometricParams);
            biometric.setOnClickListener(view -> listener.onBiometricRequested());
        }

        pinInput.setOnEditorActionListener((view, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                submit();
                return true;
            }
            return false;
        });
        if (confirmationInput != null) {
            confirmationInput.setOnEditorActionListener((view, actionId, event) -> {
                if (actionId == EditorInfo.IME_ACTION_DONE) {
                    submit();
                    return true;
                }
                return false;
            });
        }
    }

    void showMessage(String value) {
        status.setText(value);
    }

    void clearInputs() {
        pinInput.setText("");
        if (confirmationInput != null) confirmationInput.setText("");
    }

    private void submit() {
        String pin = pinInput.getText().toString();
        String confirmation = confirmationInput == null ? null : confirmationInput.getText().toString();
        if (!pin.matches("[0-9]{4,8}")) {
            showMessage("Введите от 4 до 8 цифр.");
            return;
        }
        if (confirmation != null && !pin.equals(confirmation)) {
            showMessage("Коды не совпадают. Попробуйте ещё раз.");
            confirmationInput.setText("");
            return;
        }
        clearInputs();
        listener.onPinSubmitted(pin, confirmation);
    }

    private EditText pinField(Activity activity, String hint) {
        EditText input = new EditText(activity);
        input.setSingleLine(true);
        input.setHint(hint);
        input.setHintTextColor(palette.muted);
        input.setTextColor(palette.text);
        input.setTextSize(18);
        input.setGravity(Gravity.CENTER);
        input.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        input.setImeOptions(EditorInfo.IME_ACTION_DONE);
        input.setFilters(new InputFilter[] {new InputFilter.LengthFilter(8)});
        input.setPadding(dp(activity, 16), 0, dp(activity, 16), 0);
        input.setBackground(background(palette.raised, palette.border, dp(activity, 14), dp(activity, 1)));
        return input;
    }

    private Button button(Activity activity, String label, int fill) {
        Button button = new Button(activity);
        button.setText(label);
        button.setTextColor(Color.WHITE);
        button.setTextSize(16);
        button.setAllCaps(false);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setBackground(background(fill, fill, dp(activity, 16), 0));
        return button;
    }

    private GradientDrawable background(int fill, int stroke, int radius, int strokeWidth) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(radius);
        if (strokeWidth > 0) shape.setStroke(strokeWidth, stroke);
        return shape;
    }

    private LinearLayout.LayoutParams fieldParams(Activity activity) {
        return new LinearLayout.LayoutParams(-1, dp(activity, 56));
    }

    private int dp(Activity activity, int value) {
        return Math.round(value * activity.getResources().getDisplayMetrics().density);
    }
}
