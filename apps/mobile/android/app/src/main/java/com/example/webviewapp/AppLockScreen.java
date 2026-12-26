package com.example.webviewapp;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

final class AppLockScreen extends ScrollView {
    interface Actions {
        void onCreatePin(String pin, String confirmation);
        void onUnlockPin(String pin);
        void onBiometric(String pin);
        void onReset();
    }

    private static final int INK = Color.rgb(37, 34, 31);
    private static final int MUTED = Color.rgb(111, 103, 95);
    private static final int ACCENT = Color.rgb(163, 82, 68);
    private final Actions actions;
    private EditText pinField;
    private EditText confirmationField;
    private TextView messageView;

    AppLockScreen(Context context, Actions actions) {
        super(context);
        this.actions = actions;
        setFillViewport(true);
        setBackgroundColor(Color.rgb(246, 243, 237));
        setFocusableInTouchMode(true);
    }

    void showSetup(String message) {
        LinearLayout card = beginCard();
        addBrand(card);
        addHeading(card, "Создайте PIN-код", "Он будет защищать приложение на этом устройстве.");
        pinField = addPinField(card, "Придумайте 6 цифр", "Новый PIN-код");
        confirmationField = addPinField(card, "Повторите PIN-код", "Подтверждение PIN-кода");
        messageView = addMessage(card, message);
        Button create = addPrimaryButton(card, "Создать PIN-код");
        create.setOnClickListener(view -> actions.onCreatePin(
            pinField.getText().toString(),
            confirmationField.getText().toString()
        ));
        addHint(card, "PIN хранится только на этом устройстве. Вход и данные проектов остаются в онлайн-кабинете.");
    }

    void showLocked(boolean biometricEnabled, boolean biometricAvailable, String message) {
        LinearLayout card = beginCard();
        addBrand(card);
        addHeading(card, "Жизнь самурая", "Введите PIN-код, чтобы открыть рабочую зону.");
        pinField = addPinField(card, "6 цифр", "PIN-код приложения");
        messageView = addMessage(card, message);
        Button unlock = addPrimaryButton(card, "Открыть приложение");
        unlock.setOnClickListener(view -> actions.onUnlockPin(pinField.getText().toString()));

        if (biometricAvailable) {
            Button biometric = addSecondaryButton(
                card,
                biometricEnabled ? "Войти по отпечатку или распознаванию лица" : "Включить вход по биометрии"
            );
            biometric.setOnClickListener(view -> actions.onBiometric(pinField.getText().toString()));
        } else if (biometricEnabled) {
            addHint(card, "Биометрия сейчас недоступна. Войдите по PIN-коду.");
        }

        Button reset = addTextButton(card, "Забыли PIN? Сбросить приложение");
        reset.setOnClickListener(view -> actions.onReset());
    }

    void setMessage(String message) {
        if (messageView != null) messageView.setText(message == null ? "" : message);
    }

    private LinearLayout beginCard() {
        removeAllViews();
        LinearLayout canvas = new LinearLayout(getContext());
        canvas.setGravity(Gravity.CENTER);
        canvas.setPadding(dp(22), dp(24), dp(22), dp(24));
        addView(canvas, new ScrollView.LayoutParams(
            ScrollView.LayoutParams.MATCH_PARENT,
            ScrollView.LayoutParams.MATCH_PARENT
        ));

        LinearLayout card = new LinearLayout(getContext());
        card.setOrientation(LinearLayout.VERTICAL);
        card.setGravity(Gravity.CENTER_HORIZONTAL);
        card.setPadding(dp(24), dp(28), dp(24), dp(24));
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.WHITE);
        background.setCornerRadius(dp(24));
        card.setBackground(background);
        card.setElevation(dp(5));
        canvas.addView(card, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ));
        return card;
    }

    private void addBrand(LinearLayout card) {
        TextView mark = new TextView(getContext());
        mark.setText("侍");
        mark.setTextColor(ACCENT);
        mark.setTextSize(34);
        mark.setGravity(Gravity.CENTER);
        mark.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        GradientDrawable badge = new GradientDrawable();
        badge.setColor(Color.rgb(248, 239, 232));
        badge.setCornerRadius(dp(18));
        mark.setBackground(badge);
        card.addView(mark, new LinearLayout.LayoutParams(dp(68), dp(68)));

        TextView brand = new TextView(getContext());
        brand.setText("ЖИЗНЬ САМУРАЯ");
        brand.setTextColor(MUTED);
        brand.setTextSize(11);
        brand.setLetterSpacing(0.13f);
        brand.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        brand.setGravity(Gravity.CENTER);
        addWithTopMargin(card, brand, 16);
    }

    private void addHeading(LinearLayout card, String title, String description) {
        TextView heading = new TextView(getContext());
        heading.setText(title);
        heading.setTextColor(INK);
        heading.setTextSize(23);
        heading.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        heading.setGravity(Gravity.CENTER);
        addWithTopMargin(card, heading, 18);

        TextView body = new TextView(getContext());
        body.setText(description);
        body.setTextColor(MUTED);
        body.setTextSize(14);
        body.setGravity(Gravity.CENTER);
        addWithTopMargin(card, body, 8);
    }

    private EditText addPinField(LinearLayout card, String hint, String description) {
        EditText field = new EditText(getContext());
        field.setSingleLine(true);
        field.setTextSize(20);
        field.setLetterSpacing(0.35f);
        field.setGravity(Gravity.CENTER);
        field.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        field.setFilters(new InputFilter[] { new InputFilter.LengthFilter(6) });
        field.setHint(hint);
        field.setContentDescription(description);
        field.setPadding(dp(12), dp(12), dp(12), dp(12));
        addWithTopMargin(card, field, 14);
        return field;
    }

    private TextView addMessage(LinearLayout card, String message) {
        TextView text = new TextView(getContext());
        text.setText(message == null ? "" : message);
        text.setTextColor(ACCENT);
        text.setTextSize(13);
        text.setGravity(Gravity.CENTER);
        addWithTopMargin(card, text, 8);
        return text;
    }

    private Button addPrimaryButton(LinearLayout card, String title) {
        Button button = makeButton(title, true);
        addWithTopMargin(card, button, 16);
        return button;
    }

    private Button addSecondaryButton(LinearLayout card, String title) {
        Button button = makeButton(title, false);
        addWithTopMargin(card, button, 8);
        return button;
    }

    private Button addTextButton(LinearLayout card, String title) {
        Button button = new Button(getContext());
        button.setText(title);
        button.setTextSize(13);
        button.setAllCaps(false);
        button.setTextColor(MUTED);
        button.setBackgroundTintList(ColorStateList.valueOf(Color.TRANSPARENT));
        addWithTopMargin(card, button, 10);
        return button;
    }

    private Button makeButton(String title, boolean primary) {
        Button button = new Button(getContext());
        button.setText(title);
        button.setTextSize(14);
        button.setAllCaps(false);
        button.setMinHeight(dp(50));
        button.setTextColor(primary ? Color.WHITE : ACCENT);
        button.setBackgroundTintList(ColorStateList.valueOf(
            primary ? ACCENT : Color.rgb(248, 239, 232)
        ));
        return button;
    }

    private void addHint(LinearLayout card, String text) {
        TextView hint = new TextView(getContext());
        hint.setText(text);
        hint.setTextColor(MUTED);
        hint.setTextSize(12);
        hint.setGravity(Gravity.CENTER);
        addWithTopMargin(card, hint, 12);
    }

    private void addWithTopMargin(LinearLayout parent, View child, int topDp) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        params.topMargin = dp(topDp);
        parent.addView(child, params);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
