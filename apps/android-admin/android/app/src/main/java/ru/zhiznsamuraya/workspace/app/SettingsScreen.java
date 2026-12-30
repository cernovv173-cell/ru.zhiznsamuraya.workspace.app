package ru.zhiznsamuraya.workspace.app;

import android.app.Activity;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import java.util.function.Consumer;

final class SettingsScreen extends ScrollView {
    interface Listener {
        void onChangePinRequested();
        void onDisablePinRequested();
        void onBiometricChanged(boolean enabled);
        void onAutoLockChanged(long durationMillis);
        void onThemeChanged(String themeId);
        void onTaskRemindersChanged(boolean enabled);
        void onSyncAlertsChanged(boolean enabled);
        void onReminderHourChanged(int hour);
        void onLockNowRequested();
        boolean canUseBiometrics();
    }

    private final Activity activity;
    private final AppSettings settings;
    private final ThemePalette palette;
    private final Listener listener;

    SettingsScreen(Activity activity, AppSettings settings, ThemePalette palette, Listener listener) {
        super(activity);
        this.activity = activity;
        this.settings = settings;
        this.palette = palette;
        this.listener = listener;
        build();
    }

    private void build() {
        setFillViewport(true);
        setBackgroundColor(palette.background);
        setVerticalScrollBarEnabled(false);

        LinearLayout page = new LinearLayout(activity);
        page.setOrientation(LinearLayout.VERTICAL);
        int side = dp(20);
        page.setPadding(side, dp(18), side, dp(28));
        addView(page, new LayoutParams(-1, -2));

        TextView title = text("Настройки", 30, palette.text, true);
        title.setTypeface(Typeface.SERIF, Typeface.BOLD);
        page.addView(title, matchWrap());
        TextView subtitle = text("Оформление, вход и безопасность", 17, palette.muted, false);
        LinearLayout.LayoutParams subtitleParams = matchWrap();
        subtitleParams.topMargin = dp(4);
        subtitleParams.bottomMargin = dp(20);
        page.addView(subtitle, subtitleParams);

        addSecurityCard(page);
        addThemeCard(page);
        addNotificationCard(page);
        addSoundCard(page);
    }

    private void addSecurityCard(LinearLayout page) {
        LinearLayout card = card(page, "Защита входа");

        TextView pinState = text("ПИН-код включён", 20, palette.text, true);
        card.addView(pinState, matchWrap());

        LinearLayout actions = new LinearLayout(activity);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams actionsParams = matchWrap();
        actionsParams.topMargin = dp(14);
        actionsParams.bottomMargin = dp(6);
        card.addView(actions, actionsParams);
        Button changePin = outlineButton("Изменить", palette.accent);
        changePin.setOnClickListener(view -> listener.onChangePinRequested());
        Button disablePin = outlineButton("Отключить", palette.danger);
        disablePin.setOnClickListener(view -> listener.onDisablePinRequested());
        LinearLayout.LayoutParams half = new LinearLayout.LayoutParams(0, dp(52), 1f);
        LinearLayout.LayoutParams secondHalf = new LinearLayout.LayoutParams(0, dp(52), 1f);
        secondHalf.leftMargin = dp(10);
        actions.addView(changePin, half);
        actions.addView(disablePin, secondHalf);

        divider(card);
        card.addView(toggleRow(
            "Биометрия",
            "Отпечаток пальца или распознавание лица",
            settings.isBiometricEnabled(),
            listener::onBiometricChanged
        ), matchWrap());
        if (!listener.canUseBiometrics()) {
            TextView biometricHint = text(
                "Для включения нужна зарегистрированная биометрия и поддерживаемый датчик Android.",
                14,
                palette.muted,
                false
            );
            LinearLayout.LayoutParams hintParams = matchWrap();
            hintParams.topMargin = dp(4);
            card.addView(biometricHint, hintParams);
        }

        divider(card);
        TextView autoLockLabel = text("Автоблокировка", 18, palette.text, true);
        card.addView(autoLockLabel, matchWrap());
        Spinner autoLock = new Spinner(activity);
        String[] labels = {
            "Через 1 минуту",
            "Через 5 минут",
            "Через 15 минут",
            "Не блокировать автоматически"
        };
        long[] values = {60_000L, 300_000L, 900_000L, AppSettings.AUTO_LOCK_DISABLED};
        ArrayAdapter<String> adapter = new ArrayAdapter<String>(
            activity,
            android.R.layout.simple_spinner_item,
            labels
        ) {
            @Override
            public View getView(int position, View recycled, android.view.ViewGroup parent) {
                return spinnerLabel(position, recycled, false);
            }

            @Override
            public View getDropDownView(int position, View recycled, android.view.ViewGroup parent) {
                return spinnerLabel(position, recycled, true);
            }

            private TextView spinnerLabel(int position, View recycled, boolean dropdown) {
                TextView label = recycled instanceof TextView
                    ? (TextView) recycled
                    : new TextView(activity);
                label.setText(getItem(position));
                label.setTextColor(palette.text);
                label.setTextSize(15);
                label.setGravity(Gravity.CENTER_VERTICAL);
                label.setPadding(dp(16), dp(dropdown ? 12 : 10), dp(16), dp(dropdown ? 12 : 10));
                if (dropdown) label.setBackgroundColor(palette.raised);
                return label;
            }
        };
        autoLock.setAdapter(adapter);
        autoLock.setBackground(background(palette.raised, palette.border, dp(14), dp(1)));
        int selection = 0;
        long configured = settings.getAutoLockMillis();
        for (int index = 0; index < values.length; index++) {
            if (values[index] == configured) selection = index;
        }
        autoLock.setSelection(selection, false);
        autoLock.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
            private boolean initial = true;

            @Override
            public void onItemSelected(
                android.widget.AdapterView<?> parent,
                View view,
                int position,
                long id
            ) {
                if (initial) {
                    initial = false;
                    return;
                }
                listener.onAutoLockChanged(values[position]);
            }

            @Override
            public void onNothingSelected(android.widget.AdapterView<?> parent) {
                // Keep the current timeout if the platform temporarily clears the selection.
            }
        });
        LinearLayout.LayoutParams spinnerParams = matchWrap();
        spinnerParams.topMargin = dp(10);
        card.addView(autoLock, spinnerParams);

        Button lockNow = outlineButton("Заблокировать сейчас", palette.accent);
        LinearLayout.LayoutParams lockParams = matchWrap();
        lockParams.topMargin = dp(16);
        card.addView(lockNow, lockParams);
        lockNow.setOnClickListener(view -> listener.onLockNowRequested());
    }

    private void addThemeCard(LinearLayout page) {
        LinearLayout card = card(page, "Стиль приложения");
        for (String id : ThemePalette.ids()) {
            ThemePalette choice = ThemePalette.fromId(id);
            boolean selected = choice.id.equals(palette.id);
            LinearLayout row = new LinearLayout(activity);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setPadding(dp(16), dp(14), dp(14), dp(14));
            row.setBackground(background(
                selected ? palette.selected : palette.raised,
                selected ? palette.accent : palette.border,
                dp(12),
                selected ? dp(2) : dp(1)
            ));
            row.setFocusable(true);
            row.setClickable(true);
            row.setContentDescription(choice.name + (selected ? ", выбрана" : ", выбрать тему"));

            TextView name = text(choice.name, 17, palette.text, true);
            row.addView(name, new LinearLayout.LayoutParams(0, -2, 1f));
            LinearLayout swatches = new LinearLayout(activity);
            swatches.setOrientation(LinearLayout.HORIZONTAL);
            swatches.setGravity(Gravity.CENTER_VERTICAL);
            swatches.addView(swatch(choice.swatchOne), new LinearLayout.LayoutParams(dp(16), dp(16)));
            addSwatchSpacing(swatches);
            swatches.addView(swatch(choice.swatchTwo), new LinearLayout.LayoutParams(dp(16), dp(16)));
            addSwatchSpacing(swatches);
            swatches.addView(swatch(choice.swatchThree), new LinearLayout.LayoutParams(dp(16), dp(16)));
            row.addView(swatches, new LinearLayout.LayoutParams(-2, -2));
            TextView marker = text(selected ? "✓" : "", 20, palette.accent, true);
            marker.setGravity(Gravity.RIGHT | Gravity.CENTER_VERTICAL);
            row.addView(marker, new LinearLayout.LayoutParams(dp(28), -2));
            row.setOnClickListener(view -> listener.onThemeChanged(choice.id));

            LinearLayout.LayoutParams rowParams = matchWrap();
            rowParams.topMargin = dp(10);
            card.addView(row, rowParams);
        }
    }

    private void addNotificationCard(LinearLayout page) {
        LinearLayout card = card(page, "Уведомления");
        card.addView(toggleRow(
            "Напоминать о задачах",
            "Раз в день — о просроченных задачах и делах на сегодня",
            settings.areTaskRemindersEnabled(),
            listener::onTaskRemindersChanged
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Новые задачи",
            "Уведомлять при обновлении рабочей зоны в открытом приложении",
            settings.areNewTaskAlertsEnabled(),
            settings::setNewTaskAlertsEnabled
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Изменение сроков задач",
            "Показывать, если срок существующей задачи изменился",
            settings.areDeadlineChangeAlertsEnabled(),
            settings::setDeadlineChangeAlertsEnabled
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Согласования",
            "Уведомлять о новых или обновлённых запросах на согласование",
            settings.areApprovalAlertsEnabled(),
            settings::setApprovalAlertsEnabled
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Показывать сбои синхронизации",
            "Только когда приложение открыто; изменения не отправляются автоматически повторно, если результат неизвестен",
            settings.areSyncAlertsEnabled(),
            listener::onSyncAlertsChanged
        ), matchWrap());
        divider(card);
        TextView timeLabel = text("Время ежедневного напоминания", 16, palette.text, true);
        card.addView(timeLabel, matchWrap());
        String[] labels = new String[15];
        int selected = 2;
        for (int i = 0; i < labels.length; i++) {
            int hour = i + 7;
            labels[i] = String.format(java.util.Locale.ROOT, "%02d:00", hour);
            if (hour == settings.getReminderHour()) selected = i;
        }
        Spinner time = new Spinner(activity);
        time.setAdapter(new ArrayAdapter<>(activity, android.R.layout.simple_spinner_dropdown_item, labels));
        time.setBackground(background(palette.raised, palette.border, dp(14), dp(1)));
        time.setSelection(selected, false);
        time.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
            private boolean initial = true;
            @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                if (initial) { initial = false; return; }
                listener.onReminderHourChanged(position + 7);
            }
            @Override public void onNothingSelected(android.widget.AdapterView<?> parent) { }
        });
        LinearLayout.LayoutParams timeParams = matchWrap();
        timeParams.topMargin = dp(8);
        card.addView(time, timeParams);
        TextView note = text("Напоминания используют только сохранённый на устройстве кэш задач. Разрешение Android на уведомления можно включить в настройках приложения.", 13, palette.muted, false);
        LinearLayout.LayoutParams noteParams = matchWrap();
        noteParams.topMargin = dp(10);
        card.addView(note, noteParams);
    }

    private void addSoundCard(LinearLayout page) {
        LinearLayout card = card(page, "Напоминания и звуки");
        card.addView(toggleRow(
            "Мягкий звук напоминаний",
            "Короткий тихий звон",
            settings.isReminderSoundEnabled(),
            settings::setReminderSoundEnabled
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Звук «Готово»",
            "После завершения дела, проекта или записи оплаты",
            settings.isDoneSoundEnabled(),
            settings::setDoneSoundEnabled
        ), matchWrap());
        divider(card);
        card.addView(toggleRow(
            "Тихие часы",
            "Без звука с 22:00 до 08:00",
            settings.isQuietHoursEnabled(),
            settings::setQuietHoursEnabled
        ), matchWrap());
        TextView note = text(
            "Android может задерживать уведомления в режиме энергосбережения. "
                + "Разрешения приложения и настройки звука телефона остаются главными.",
            14,
            palette.muted,
            false
        );
        LinearLayout.LayoutParams noteParams = matchWrap();
        noteParams.topMargin = dp(16);
        card.addView(note, noteParams);
    }

    private LinearLayout card(LinearLayout parent, String title) {
        LinearLayout card = new LinearLayout(activity);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(20), dp(20), dp(20), dp(20));
        card.setBackground(background(palette.card, palette.card, dp(16), 0));
        TextView heading = text(title, 22, palette.text, true);
        heading.setTypeface(Typeface.SERIF, Typeface.BOLD);
        card.addView(heading, matchWrap());
        LinearLayout.LayoutParams params = matchWrap();
        params.bottomMargin = dp(16);
        parent.addView(card, params);
        return card;
    }

    private LinearLayout toggleRow(
        String title,
        String description,
        boolean checked,
        Consumer<Boolean> onChange
    ) {
        LinearLayout row = new LinearLayout(activity);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(68));
        LinearLayout copy = new LinearLayout(activity);
        copy.setOrientation(LinearLayout.VERTICAL);
        TextView heading = text(title, 16, palette.text, true);
        copy.addView(heading, matchWrap());
        TextView detail = text(description, 13, palette.muted, false);
        LinearLayout.LayoutParams detailParams = matchWrap();
        detailParams.topMargin = dp(3);
        copy.addView(detail, detailParams);
        row.addView(copy, new LinearLayout.LayoutParams(0, -2, 1f));

        android.widget.Switch toggle = new android.widget.Switch(activity);
        toggle.setChecked(checked);
        int[][] states = {new int[] {android.R.attr.state_checked}, new int[] {}};
        toggle.setThumbTintList(new ColorStateList(states, new int[] {palette.accent, palette.muted}));
        toggle.setTrackTintList(new ColorStateList(states, new int[] {
            withAlpha(palette.accent, 105), withAlpha(palette.muted, 90)
        }));
        toggle.setContentDescription(title);
        toggle.setOnCheckedChangeListener((button, enabled) -> onChange.accept(enabled));
        row.addView(toggle, new LinearLayout.LayoutParams(-2, -2));
        row.setOnClickListener(view -> toggle.setChecked(!toggle.isChecked()));
        return row;
    }

    private Button outlineButton(String label, int color) {
        Button button = new Button(activity);
        button.setText(label);
        button.setTextColor(color);
        button.setTextSize(15);
        button.setAllCaps(false);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setBackground(background(palette.card, palette.border, dp(16), dp(1)));
        button.setMinHeight(dp(48));
        return button;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(activity);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return view;
    }

    private View swatch(int color) {
        View view = new View(activity);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setShape(GradientDrawable.OVAL);
        view.setBackground(shape);
        return view;
    }

    private void addSwatchSpacing(LinearLayout row) {
        row.addView(new View(activity), new LinearLayout.LayoutParams(dp(6), 1));
    }

    private void divider(LinearLayout parent) {
        View line = new View(activity);
        line.setBackgroundColor(palette.border);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, dp(1));
        params.topMargin = dp(14);
        params.bottomMargin = dp(14);
        parent.addView(line, params);
    }

    private GradientDrawable background(int fill, int stroke, int radius, int strokeWidth) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(radius);
        if (strokeWidth > 0) shape.setStroke(strokeWidth, stroke);
        return shape;
    }

    private LinearLayout.LayoutParams matchWrap() {
        return new LinearLayout.LayoutParams(-1, -2);
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private int withAlpha(int color, int alpha) {
        return android.graphics.Color.argb(alpha, android.graphics.Color.red(color),
            android.graphics.Color.green(color), android.graphics.Color.blue(color));
    }
}
