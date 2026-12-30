package ru.zhiznsamuraya.workspace.app;

import android.app.AlertDialog;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import androidx.fragment.app.FragmentActivity;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Native Android workspace backed by the existing authenticated website API. */
public final class NativeAdminActivity extends FragmentActivity {
    private static final String[] SECTION_IDS = {
        "overview", "projects", "tasks", "clients", "finance", "prices", "reviews",
        "portfolio", "announcement", "templates", "team", "activity"
    };
    private static final String[] SECTION_LABELS = {
        "Обзор", "Проекты", "Задачи", "Клиенты", "Финансы", "Цены", "Отзывы",
        "Портфолио", "Вывеска", "Шаблоны", "Команда", "Журнал"
    };
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable inactivityLock = this::lockWorkspace;
    private AppSettings appSettings;
    private ThemePalette palette;
    private AdminSessionStore sessionStore;
    private AdminApiClient api;
    private BiometricAccess biometricAccess;
    private LinearLayout root;
    private LinearLayout toolbar;
    private TextView toolbarTitle;
    private Button toolbarAction;
    private HorizontalScrollView navScroll;
    private LinearLayout navRow;
    private FrameLayout stage;
    private ProgressBar progress;
    private String username = "";
    private String role = "";
    private String currentSection = "overview";
    private boolean unlocked;
    private boolean pinSetupMode;
    private boolean restoredSessionCheck;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        appSettings = new AppSettings(this);
        palette = ThemePalette.fromId(appSettings.getThemeId());
        sessionStore = new AdminSessionStore(this);
        try {
            api = new AdminApiClient(this, sessionStore);
        } catch (Exception exception) {
            api = null;
        }
        buildScaffold();
        createBiometricAccess();
        applySystemTheme();
        if (api == null) {
            showMessagePage("Не удалось настроить подключение", "Проверьте защищённый адрес в конфигурации приложения.");
            return;
        }
        JSONObject stored = sessionStore.read();
        if (stored == null || apiSessionCookieMissing()) {
            showLogin("");
        } else {
            restoredSessionCheck = true;
            showBusy("Проверяем защищённую сессию…");
            runApi(() -> api.get("/api/auth/session"), result -> acceptServerSession(result, false), this::handleSessionFailure);
        }
    }

    private boolean apiSessionCookieMissing() {
        String cookie = sessionStore.cookie();
        return cookie == null || cookie.trim().isEmpty();
    }

    private void buildScaffold() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(palette.background);

        toolbar = new LinearLayout(this);
        toolbar.setOrientation(LinearLayout.HORIZONTAL);
        toolbar.setGravity(Gravity.CENTER_VERTICAL);
        toolbar.setPadding(dp(18), dp(5), dp(10), dp(5));
        toolbarTitle = new TextView(this);
        toolbarTitle.setText("Жизнь самурая");
        toolbarTitle.setTextColor(palette.text);
        toolbarTitle.setTextSize(19);
        toolbarTitle.setTypeface(Typeface.SERIF, Typeface.BOLD);
        toolbar.addView(toolbarTitle, new LinearLayout.LayoutParams(0, -2, 1f));
        toolbarAction = button("Выйти", palette.accent, true);
        toolbarAction.setOnClickListener(view -> logout());
        toolbar.addView(toolbarAction, new LinearLayout.LayoutParams(-2, dp(44)));
        root.addView(toolbar, new LinearLayout.LayoutParams(-1, dp(58)));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setIndeterminate(true);
        progress.setVisibility(View.GONE);
        root.addView(progress, new LinearLayout.LayoutParams(-1, dp(3)));

        navScroll = new HorizontalScrollView(this);
        navScroll.setHorizontalScrollBarEnabled(false);
        navScroll.setVisibility(View.GONE);
        navRow = new LinearLayout(this);
        navRow.setOrientation(LinearLayout.HORIZONTAL);
        navRow.setPadding(dp(12), dp(8), dp(12), dp(8));
        navScroll.addView(navRow, new HorizontalScrollView.LayoutParams(-2, -2));
        root.addView(navScroll, new LinearLayout.LayoutParams(-1, -2));

        stage = new FrameLayout(this);
        stage.setBackgroundColor(palette.background);
        root.addView(stage, new LinearLayout.LayoutParams(-1, 0, 1f));
        setContentView(root);
    }

    private void createBiometricAccess() {
        biometricAccess = new BiometricAccess(this, new BiometricAccess.Listener() {
            @Override public void onEnabled() {
                appSettings.setBiometricEnabled(true);
                Toast.makeText(NativeAdminActivity.this, "Биометрия включена", Toast.LENGTH_SHORT).show();
                showSettingsScreen();
            }
            @Override public void onUnlocked() {
                appSettings.clearPinFailureCount();
                unlockWorkspace();
            }
            @Override public void onUnlockMessage(String message) {
                showPinMessage(message);
            }
            @Override public void onEnrollmentRequired() {
                appSettings.setBiometricEnabled(false);
                showSettingsScreen();
            }
        });
    }

    private void acceptServerSession(JSONObject session, boolean fromLogin) {
        username = session.optString("username", "");
        role = session.optString("role", "VIEWER");
        try {
            api.setIdentity(username, role);
        } catch (Exception exception) {
            showLogin("Не удалось безопасно сохранить сессию. Попробуйте войти ещё раз.");
            return;
        }
        if (appSettings.hasPin()) showGate(false);
        else showGate(true);
    }

    private void showLogin(String message) {
        unlocked = false;
        mainHandler.removeCallbacks(inactivityLock);
        navScroll.setVisibility(View.GONE);
        toolbar.setVisibility(View.VISIBLE);
        toolbarTitle.setText("Админка · вход");
        toolbarAction.setVisibility(View.GONE);
        LinearLayout page = pageColumn();
        page.setGravity(Gravity.CENTER_HORIZONTAL);
        page.setPadding(dp(22), dp(30), dp(22), dp(30));
        TextView mark = label("◆", 30, palette.accent, true);
        mark.setGravity(Gravity.CENTER);
        page.addView(mark, new LinearLayout.LayoutParams(-1, dp(42)));
        TextView heading = label("Рабочая зона", 29, palette.text, true);
        heading.setGravity(Gravity.CENTER);
        heading.setTypeface(Typeface.SERIF, Typeface.BOLD);
        LinearLayout.LayoutParams headingParams = wrap();
        headingParams.topMargin = dp(3);
        page.addView(heading, headingParams);
        TextView intro = label("Войдите под своей учётной записью администратора сайта.", 15, palette.muted, false);
        intro.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams introParams = wrap();
        introParams.topMargin = dp(8);
        introParams.bottomMargin = dp(22);
        page.addView(intro, introParams);
        LinearLayout card = cardBox();
        EditText userField = field("Логин", false);
        userField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        EditText passwordField = field("Пароль", false);
        passwordField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        card.addView(userField, matchWrap());
        LinearLayout.LayoutParams passwordParams = matchWrap();
        passwordParams.topMargin = dp(10);
        card.addView(passwordField, passwordParams);
        TextView error = label(message, 14, palette.danger, false);
        LinearLayout.LayoutParams errorParams = matchWrap();
        errorParams.topMargin = dp(8);
        card.addView(error, errorParams);
        Button login = button("Войти", palette.accent, true);
        LinearLayout.LayoutParams loginParams = matchWrap();
        loginParams.topMargin = dp(12);
        card.addView(login, loginParams);
        login.setOnClickListener(view -> {
            String name = userField.getText().toString().trim();
            String password = passwordField.getText().toString();
            if (name.isEmpty() || password.isEmpty()) {
                error.setText("Введите логин и пароль.");
                return;
            }
            login.setEnabled(false);
            error.setText("Подключаемся к серверу…");
            JSONObject credentials = new JSONObject();
            try {
                credentials.put("username", name);
                credentials.put("password", password);
            } catch (JSONException ignored) { }
            runApi(() -> api.post("/api/auth/login", credentials), result -> {
                passwordField.setText("");
                login.setEnabled(true);
                acceptServerSession(result, true);
            }, exception -> {
                login.setEnabled(true);
                error.setText(errorMessage(exception));
            });
        });
        page.addView(card, new LinearLayout.LayoutParams(-1, -2));
        TextView secure = label("Соединение защищено HTTPS. Пароль не сохраняется; сессия хранится зашифрованно на устройстве.", 13, palette.muted, false);
        LinearLayout.LayoutParams secureParams = wrap();
        secureParams.topMargin = dp(14);
        page.addView(secure, secureParams);
        showStage(scroll(page));
    }

    private void showGate(boolean setup) {
        unlocked = false;
        pinSetupMode = setup;
        navScroll.setVisibility(View.GONE);
        toolbar.setVisibility(View.GONE);
        PinGateView gate = new PinGateView(
            this,
            palette,
            setup,
            !setup && appSettings.isBiometricEnabled() && biometricAccess.isAvailable(),
            new PinGateView.Listener() {
                @Override public void onPinSubmitted(String pin, String confirmation) {
                    handlePin(pin);
                }
                @Override public void onBiometricRequested() {
                    biometricAccess.authenticateForUnlock();
                }
            }
        );
        showStage(gate);
    }

    private void handlePin(String pin) {
        if (pinSetupMode) {
            try {
                appSettings.savePin(pin);
                if (!appSettings.hasBiometricPreference()) appSettings.setBiometricEnabled(biometricAccess.isAvailable());
                unlockWorkspace();
            } catch (RuntimeException exception) {
                showPinMessage("Не удалось сохранить PIN-код.");
            }
            return;
        }
        long now = System.currentTimeMillis();
        long lockout = appSettings.getPinLockoutRemainingMillis(now);
        if (lockout > 0L) {
            showPinMessage("Подождите " + Math.max(1L, (lockout + 999L) / 1000L) + " сек. и попробуйте снова.");
            return;
        }
        try {
            if (appSettings.verifyPin(pin)) {
                appSettings.clearPinFailureCount();
                unlockWorkspace();
                return;
            }
        } catch (RuntimeException exception) {
            showPinMessage("Не удалось проверить PIN-код.");
            return;
        }
        long remaining = appSettings.recordFailedPinAttempt(now);
        showPinMessage(remaining > 0L
            ? "Слишком много ошибок. Повторите через " + Math.max(1L, (remaining + 999L) / 1000L) + " сек."
            : "Неверный PIN-код.");
    }

    private void showPinMessage(String message) {
        if (stage != null && stage.getChildCount() > 0 && stage.getChildAt(0) instanceof PinGateView) {
            ((PinGateView) stage.getChildAt(0)).showMessage(message);
        }
    }

    private void unlockWorkspace() {
        unlocked = true;
        appSettings.setBackgroundAt(0L);
        toolbar.setVisibility(View.VISIBLE);
        toolbarTitle.setText("Жизнь самурая · " + username);
        toolbarAction.setVisibility(View.VISIBLE);
        toolbarAction.setText("Настройки");
        toolbarAction.setOnClickListener(view -> showSettingsScreen());
        navScroll.setVisibility(View.VISIBLE);
        buildNavigation();
        scheduleInactivityLock();
        showSection("overview");
    }

    private void buildNavigation() {
        navRow.removeAllViews();
        for (int i = 0; i < SECTION_IDS.length; i++) {
            String id = SECTION_IDS[i];
            if ("reviews".equals(id) && !"OWNER".equals(role)) continue;
            if ("team".equals(id) && !"OWNER".equals(role)) continue;
            final String section = id;
            Button item = button(SECTION_LABELS[i], id.equals(currentSection) ? palette.accent : palette.raised, id.equals(currentSection));
            if (!id.equals(currentSection)) item.setTextColor(palette.text);
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-2, dp(40));
            params.rightMargin = dp(8);
            navRow.addView(item, params);
            item.setOnClickListener(view -> showSection(section));
        }
    }

    private void showSection(String section) {
        if (!unlocked) return;
        currentSection = section;
        toolbarTitle.setText("Жизнь самурая · " + username);
        toolbarAction.setText("Настройки");
        toolbarAction.setOnClickListener(view -> showSettingsScreen());
        buildNavigation();
        showBusy("Загружаем раздел…");
        switch (section) {
            case "overview":
            case "projects":
            case "tasks":
            case "clients":
            case "finance":
                runApi(() -> api.get("/api/workspace"), data -> renderWorkspaceSection(section, data), this::showSectionError);
                break;
            case "prices":
                runApi(() -> api.get("/api/workspace/service-prices"), data -> renderPrices(data), this::showSectionError);
                break;
            case "reviews":
                runApi(() -> api.get("/api/workspace/public-reviews"), this::renderReviews, this::showSectionError);
                break;
            case "portfolio":
                runApi(() -> api.get("/api/workspace/portfolio"), this::renderPortfolio, this::showSectionError);
                break;
            case "announcement":
                runApi(() -> api.get("/api/workspace/homepage-announcement"), this::renderAnnouncement, this::showSectionError);
                break;
            case "templates":
                runApi(() -> api.get("/api/workspace/templates"), this::renderTemplates, this::showSectionError);
                break;
            case "team":
                runApi(() -> api.get("/api/workspace/team/users"), this::renderTeam, this::showSectionError);
                break;
            case "activity":
                runApi(() -> api.get("/api/workspace/activity?limit=50"), this::renderActivity, this::showSectionError);
                break;
            default:
                showMessagePage("Раздел не найден", "Выберите раздел из меню.");
        }
    }

    private void renderWorkspaceSection(String section, JSONObject data) {
        JSONArray projects = array(data, "projects");
        JSONArray clients = array(data, "clients");
        LinearLayout page = pageColumn();
        page.addView(sectionHeading(sectionTitle(section), "Актуальные данные рабочей зоны"), matchWrap());
        if ("overview".equals(section)) {
            long activeProjects = 0;
            BigInteger balance = BigInteger.ZERO;
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null) continue;
                if (!"COMPLETED".equals(project.optString("status"))) activeProjects++;
                balance = balance.add(big(project.optString("totalKopecks", "0")).subtract(totalPayments(array(project, "payments"))));
            }
            LinearLayout metrics = new LinearLayout(this);
            metrics.setOrientation(LinearLayout.HORIZONTAL);
            metrics.addView(metric("Проекты", String.valueOf(projects.length())), new LinearLayout.LayoutParams(0, -2, 1f));
            metrics.addView(metric("Клиенты", String.valueOf(clients.length())), new LinearLayout.LayoutParams(0, -2, 1f));
            LinearLayout.LayoutParams metricsParams = matchWrap();
            metricsParams.bottomMargin = dp(14);
            page.addView(metrics, metricsParams);
            LinearLayout stats = new LinearLayout(this);
            stats.setOrientation(LinearLayout.HORIZONTAL);
            stats.addView(metric("В работе", String.valueOf(activeProjects)), new LinearLayout.LayoutParams(0, -2, 1f));
            stats.addView(metric("К оплате", money(balance.toString())), new LinearLayout.LayoutParams(0, -2, 1f));
            page.addView(stats, metricsParams);
            addSectionLabel(page, "Ближайшая работа");
            for (int i = 0; i < Math.min(projects.length(), 5); i++) addProjectCard(page, projects.optJSONObject(i));
            if (projects.length() == 0) page.addView(emptyText("Пока нет проектов."), matchWrap());
            addAction(page, "Открыть все проекты", () -> showSection("projects"));
        } else if ("projects".equals(section)) {
            if (canEdit()) addAction(page, "＋ Новый проект", () -> showCreateProjectDialog(clients));
            for (int i = 0; i < projects.length(); i++) addProjectCard(page, projects.optJSONObject(i));
            if (projects.length() == 0) page.addView(emptyText("Проектов пока нет."), matchWrap());
        } else if ("tasks".equals(section)) {
            if (canEdit()) addAction(page, "＋ Новая задача", () -> showCreateTaskDialog(projects));
            int taskCount = 0;
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null) continue;
                JSONArray tasks = array(project, "tasks");
                taskCount += tasks.length();
                for (int j = 0; j < tasks.length(); j++) addTaskCard(page, project, tasks.optJSONObject(j));
            }
            if (taskCount == 0) page.addView(emptyText("Список задач пока пуст."), matchWrap());
        } else if ("clients".equals(section)) {
            if (canEdit()) addAction(page, "＋ Новый клиент", this::showCreateClientDialog);
            for (int i = 0; i < clients.length(); i++) addClientCard(page, clients.optJSONObject(i));
            if (clients.length() == 0) page.addView(emptyText("Клиентов пока нет."), matchWrap());
        } else if ("finance".equals(section)) {
            BigInteger incoming = BigInteger.ZERO;
            BigInteger expenses = BigInteger.ZERO;
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null) continue;
                incoming = incoming.add(sum(array(project, "payments"), "amountKopecks"));
                expenses = expenses.add(sum(array(project, "expenses"), "amountKopecks"));
            }
            LinearLayout metrics = new LinearLayout(this);
            metrics.setOrientation(LinearLayout.HORIZONTAL);
            metrics.addView(metric("Получено", money(incoming.toString())), new LinearLayout.LayoutParams(0, -2, 1f));
            metrics.addView(metric("Расходы", money(expenses.toString())), new LinearLayout.LayoutParams(0, -2, 1f));
            page.addView(metrics, matchWrap());
            addSectionLabel(page, "Движение по проектам");
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null) continue;
                LinearLayout card = cardBox();
                card.addView(label(project.optString("title", "Проект"), 18, palette.text, true), matchWrap());
                card.addView(label(project.optString("clientName", ""), 14, palette.muted, false), matchWrap());
                card.addView(label("Получено: " + money(sum(array(project, "payments"), "amountKopecks").toString())
                    + "  ·  Расходы: " + money(sum(array(project, "expenses"), "amountKopecks").toString()), 14, palette.text, false), matchWrap());
                if (canFinance()) {
                    LinearLayout actions = horizontal();
                    Button payment = button("＋ Оплата", palette.accent, true);
                    Button expense = button("＋ Расход", palette.raised, false);
                    expense.setTextColor(palette.text);
                    actions.addView(payment, new LinearLayout.LayoutParams(0, dp(46), 1f));
                    LinearLayout.LayoutParams expParams = new LinearLayout.LayoutParams(0, dp(46), 1f);
                    expParams.leftMargin = dp(8);
                    actions.addView(expense, expParams);
                    card.addView(actions, matchWrap());
                    payment.setOnClickListener(view -> showPaymentDialog(project));
                    expense.setOnClickListener(view -> showExpenseDialog(project));
                }
                page.addView(card, matchWrap());
            }
        }
        showStage(scroll(page));
    }

    private void addProjectCard(LinearLayout page, JSONObject project) {
        if (project == null) return;
        LinearLayout card = cardBox();
        card.setClickable(true);
        card.setFocusable(true);
        card.addView(label(project.optString("title", "Проект"), 18, palette.text, true), matchWrap());
        card.addView(label(project.optString("clientName", "Клиент"), 14, palette.muted, false), topMargin(matchWrap(), 3));
        String status = statusLabel(project.optString("status", ""));
        BigInteger total = big(project.optString("totalKopecks", "0"));
        BigInteger paid = sum(array(project, "payments"), "amountKopecks");
        card.addView(label(status + "  ·  " + money(total.toString()) + "  ·  оплачено " + money(paid.toString()), 14, palette.text, false), topMargin(matchWrap(), 8));
        String next = project.optString("nextAction", "").trim();
        if (!next.isEmpty()) card.addView(label("Дальше: " + next, 14, palette.muted, false), topMargin(matchWrap(), 5));
        card.setOnClickListener(view -> showProjectDetails(project));
        page.addView(card, matchWrap());
    }

    private void addClientCard(LinearLayout page, JSONObject client) {
        if (client == null) return;
        LinearLayout card = cardBox();
        card.addView(label(client.optString("name", "Клиент"), 18, palette.text, true), matchWrap());
        String detail = client.optString("phone", "") + (client.optString("company", "").isEmpty() ? "" : " · " + client.optString("company"));
        card.addView(label(detail, 14, palette.muted, false), topMargin(matchWrap(), 4));
        card.addView(label("Статус: " + clientStatusLabel(client.optString("status", "LEAD")), 14, palette.text, false), topMargin(matchWrap(), 5));
        if (!client.optString("nextContactAction", "").isEmpty()) {
            card.addView(label("Следующий контакт: " + client.optString("nextContactAction"), 14, palette.muted, false), topMargin(matchWrap(), 4));
        }
        LinearLayout actions = horizontal();
        if (canEdit()) {
            Button edit = button("Изменить", palette.raised, false);
            edit.setTextColor(palette.text);
            actions.addView(edit, new LinearLayout.LayoutParams(0, dp(44), 1f));
            edit.setOnClickListener(view -> showEditClientDialog(client));
        }
        Button interaction = button("＋ Записать контакт", palette.accent, true);
        LinearLayout.LayoutParams interactionParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
        if (actions.getChildCount() > 0) interactionParams.leftMargin = dp(8);
        actions.addView(interaction, interactionParams);
        interaction.setOnClickListener(view -> showInteractionDialog(client));
        card.addView(actions, topMargin(matchWrap(), 10));
        page.addView(card, matchWrap());
    }

    private void addTaskCard(LinearLayout page, JSONObject project, JSONObject task) {
        if (project == null || task == null) return;
        String projectId = project.optString("id", "");
        String taskId = task.optString("id", "");
        if (projectId.isEmpty() || taskId.isEmpty()) return;

        LinearLayout card = cardBox();
        card.addView(label(task.optString("title", "Задача"), 17, palette.text, true), matchWrap());
        card.addView(label(project.optString("title", "Проект"), 13, palette.muted, false), topMargin(matchWrap(), 3));
        String status = task.optString("status", "TODO");
        String priority = task.optString("priority", "NORMAL");
        card.addView(label(taskStatus(status) + " · " + taskPriority(priority) + dueSuffix(task.optString("dueAt", "")), 14, palette.text, false), topMargin(matchWrap(), 7));
        String description = task.optString("description", "").trim();
        if (!description.isEmpty()) card.addView(label(description, 14, palette.muted, false), topMargin(matchWrap(), 5));

        if (canEdit()) {
            LinearLayout actions = horizontal();
            Button edit = button("Изменить", palette.raised, false);
            edit.setTextColor(palette.text);
            Button advance = button(taskNextAction(status), palette.accent, true);
            actions.addView(edit, new LinearLayout.LayoutParams(0, dp(44), 1f));
            LinearLayout.LayoutParams advanceParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
            advanceParams.leftMargin = dp(8);
            actions.addView(advance, advanceParams);
            card.addView(actions, topMargin(matchWrap(), 10));
            edit.setOnClickListener(view -> showEditTaskDialog(project, task));
            advance.setOnClickListener(view -> updateTaskStatus(project, task, taskNextStatus(status)));
        }
        page.addView(card, matchWrap());
    }

    private void showCreateTaskDialog(JSONArray projects) {
        if (projects == null || projects.length() == 0) {
            toast("Сначала создайте проект, чтобы добавить задачу.");
            return;
        }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        Spinner projectSpinner = new Spinner(this);
        List<String> projectTitles = new ArrayList<>();
        for (int i = 0; i < projects.length(); i++) {
            JSONObject project = projects.optJSONObject(i);
            projectTitles.add(project == null ? "Проект" : project.optString("title", "Проект"));
        }
        projectSpinner.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, projectTitles));
        form.addView(projectSpinner, matchWrap());
        EditText title = field("Название задачи", false);
        EditText description = field("Описание (необязательно)", true);
        Spinner status = spinner(new String[] {"К выполнению", "В работе", "Ждём клиента", "Готово"}, "К выполнению");
        Spinner priority = spinner(new String[] {"Обычный", "Низкий", "Высокий"}, "Обычный");
        EditText due = field("Срок, ГГГГ-ММ-ДД (необязательно)", false);
        form.addView(title, topMargin(matchWrap(), 8));
        form.addView(description, topMargin(matchWrap(), 8));
        form.addView(status, topMargin(matchWrap(), 8));
        form.addView(priority, topMargin(matchWrap(), 8));
        form.addView(due, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Новая задача").setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton("Создать", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String dueAt = parseTaskDueDate(value(due));
            if (value(title).isEmpty()) { title.setError("Введите название"); return; }
            if (!value(due).isEmpty() && dueAt == null) { due.setError("Укажите дату в формате ГГГГ-ММ-ДД"); return; }
            JSONObject project = projects.optJSONObject(projectSpinner.getSelectedItemPosition());
            if (project == null || project.optString("id", "").isEmpty()) { toast("Не удалось выбрать проект."); return; }
            JSONObject body = taskBody(title, description, status, priority, dueAt);
            dialog.dismiss();
            runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/tasks", body),
                "Задача создана.", () -> showSection(currentSection));
        }));
        dialog.show();
    }

    private void showCreateTaskDialog(JSONObject project) {
        if (project == null || project.optString("id", "").isEmpty()) return;
        showTaskEditor("Новая задача", project, null);
    }

    private void showEditTaskDialog(JSONObject project, JSONObject task) {
        if (project == null || task == null) return;
        showTaskEditor("Изменить задачу", project, task);
    }

    private void showTaskEditor(String dialogTitle, JSONObject project, JSONObject task) {
        EditText title = field("Название задачи", false);
        EditText description = field("Описание (необязательно)", true);
        Spinner status = spinner(new String[] {"К выполнению", "В работе", "Ждём клиента", "Готово"}, taskStatusChoice(task == null ? "TODO" : task.optString("status", "TODO")));
        Spinner priority = spinner(new String[] {"Обычный", "Низкий", "Высокий"}, taskPriorityChoice(task == null ? "NORMAL" : task.optString("priority", "NORMAL")));
        EditText due = field("Срок, ГГГГ-ММ-ДД (необязательно)", false);
        if (task != null) {
            title.setText(task.optString("title", ""));
            description.setText(task.optString("description", ""));
            String taskDate = dateText(task.optString("dueAt", ""));
            due.setText("—".equals(taskDate) ? "" : taskDate);
        }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(title, matchWrap());
        form.addView(description, topMargin(matchWrap(), 8));
        form.addView(status, topMargin(matchWrap(), 8));
        form.addView(priority, topMargin(matchWrap(), 8));
        form.addView(due, topMargin(matchWrap(), 8));
        AlertDialog.Builder builder = new AlertDialog.Builder(this).setTitle(dialogTitle).setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton(task == null ? "Создать" : "Сохранить", null);
        if (task != null) builder.setNeutralButton("Удалить", null);
        AlertDialog dialog = builder.create();
        dialog.setOnShowListener(ignored -> {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
                String dueAt = parseTaskDueDate(value(due));
                if (value(title).isEmpty()) { title.setError("Введите название"); return; }
                if (!value(due).isEmpty() && dueAt == null) { due.setError("Укажите дату в формате ГГГГ-ММ-ДД"); return; }
                JSONObject body = taskBody(title, description, status, priority, dueAt);
                dialog.dismiss();
                String projectId = project.optString("id");
                if (task == null) {
                    runMutation(() -> api.post("/api/workspace/projects/" + projectId + "/tasks", body), "Задача создана.", () -> showSection(currentSection));
                } else {
                    runMutation(() -> api.patch("/api/workspace/projects/" + projectId + "/tasks/" + task.optString("id"), body), "Задача обновлена.", () -> showSection(currentSection));
                }
            });
            Button delete = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
            if (task != null && delete != null) delete.setOnClickListener(view -> {
                new AlertDialog.Builder(this).setTitle("Удалить задачу?")
                    .setMessage(task.optString("title", "Задача"))
                    .setNegativeButton("Отмена", null)
                    .setPositiveButton("Удалить", (confirm, which) -> {
                        dialog.dismiss();
                        runMutation(() -> api.delete("/api/workspace/projects/" + project.optString("id") + "/tasks/" + task.optString("id")),
                            "Задача удалена.", () -> showSection(currentSection));
                    }).show();
            });
        });
        dialog.show();
    }

    private JSONObject taskBody(EditText title, EditText description, Spinner status, Spinner priority, String dueAt) {
        JSONObject body = new JSONObject();
        try {
            body.put("title", value(title));
            body.put("description", value(description));
            body.put("status", taskStatusValue(status.getSelectedItem().toString()));
            body.put("priority", taskPriorityValue(priority.getSelectedItem().toString()));
            body.put("dueAt", dueAt == null ? JSONObject.NULL : dueAt);
        } catch (JSONException ignored) { }
        return body;
    }

    private void updateTaskStatus(JSONObject project, JSONObject task, String status) {
        JSONObject body = new JSONObject();
        try { body.put("status", status); } catch (JSONException ignored) { }
        runMutation(() -> api.patch("/api/workspace/projects/" + project.optString("id") + "/tasks/" + task.optString("id"), body),
            "Статус задачи обновлён.", () -> showSection(currentSection));
    }

    private String parseTaskDueDate(String date) {
        if (date == null || date.trim().isEmpty()) return null;
        try { return LocalDate.parse(date.trim()).atStartOfDay(ZoneId.of("Europe/Moscow")).toInstant().toString(); }
        catch (Exception ignored) { return null; }
    }

    private void showProjectDetails(JSONObject project) {
        String id = project.optString("id", "");
        if (id.isEmpty()) return;
        LinearLayout page = pageColumn();
        String title = project.optString("title", "Проект");
        page.addView(sectionHeading(title, project.optString("clientName", "")), matchWrap());
        page.addView(metric("Сумма договора", money(project.optString("totalKopecks", "0"))), matchWrap());
        page.addView(label("Статус: " + statusLabel(project.optString("status", "")), 15, palette.text, false), topMargin(matchWrap(), 8));
        page.addView(label("Срок: " + dateText(project.optString("deadlineAt", "")), 14, palette.muted, false), topMargin(matchWrap(), 5));
        if (!project.optString("nextAction", "").isEmpty()) page.addView(label("Следующий шаг: " + project.optString("nextAction"), 15, palette.text, false), topMargin(matchWrap(), 8));
        if (!project.optString("notes", "").isEmpty()) page.addView(label(project.optString("notes"), 14, palette.muted, false), topMargin(matchWrap(), 8));
        LinearLayout actions = horizontal();
        if (canEdit()) {
            Button edit = button("Изменить проект", palette.accent, true);
            actions.addView(edit, new LinearLayout.LayoutParams(0, dp(48), 1f));
            edit.setOnClickListener(view -> showEditProjectDialog(project));
        }
        if (canFinance()) {
            Button pay = button("＋ Оплата", palette.raised, false);
            pay.setTextColor(palette.text);
            LinearLayout.LayoutParams payParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
            if (actions.getChildCount() > 0) payParams.leftMargin = dp(8);
            actions.addView(pay, payParams);
            pay.setOnClickListener(view -> showPaymentDialog(project));
        }
        if (actions.getChildCount() > 0) page.addView(actions, topMargin(matchWrap(), 12));
        if (canFinance()) addAction(page, "＋ Добавить расход", () -> showExpenseDialog(project));
        JSONArray payments = array(project, "payments");
        addSectionLabel(page, "Оплаты · " + money(sum(payments, "amountKopecks").toString()));
        for (int i = 0; i < payments.length(); i++) {
            JSONObject item = payments.optJSONObject(i);
            if (item != null) addInfoCard(page, money(item.optString("amountKopecks", "0")) + " · " + paymentKind(item.optString("kind", "")), dateText(item.optString("paidAt", "")) + noteSuffix(item.optString("note", "")));
        }
        JSONArray expenses = array(project, "expenses");
        addSectionLabel(page, "Расходы · " + money(sum(expenses, "amountKopecks").toString()));
        for (int i = 0; i < expenses.length(); i++) {
            JSONObject item = expenses.optJSONObject(i);
            if (item != null) addInfoCard(page, item.optString("title", "Расход"), money(item.optString("amountKopecks", "0")) + " · " + dateText(item.optString("spentAt", "")));
        }
        JSONArray tasks = array(project, "tasks");
        addSectionLabel(page, "Задачи · " + tasks.length());
        if (canEdit()) addAction(page, "＋ Добавить задачу", () -> showCreateTaskDialog(project));
        for (int i = 0; i < tasks.length(); i++) addTaskCard(page, project, tasks.optJSONObject(i));
        JSONArray checks = array(project, "checks");
        addSectionLabel(page, "Чек-лист · " + checks.length());
        for (int i = 0; i < checks.length(); i++) {
            JSONObject check = checks.optJSONObject(i);
            if (check == null) continue;
            LinearLayout row = horizontal();
            CheckBox box = new CheckBox(this);
            box.setButtonTintList(android.content.res.ColorStateList.valueOf(palette.accent));
            box.setChecked(check.optBoolean("completed", false));
            row.addView(box, new LinearLayout.LayoutParams(dp(42), dp(44)));
            row.addView(label(check.optString("title", "Пункт"), 15, palette.text, false), new LinearLayout.LayoutParams(0, -2, 1f));
            box.setEnabled(canEdit());
            box.setOnCheckedChangeListener((button, checked) -> {
                JSONObject body = new JSONObject();
                try { body.put("completed", checked); } catch (JSONException ignored) { }
                runMutation(() -> api.patch("/api/workspace/projects/" + id + "/checks/" + check.optString("id"), body), "Пункт обновлён.", () -> showSection("projects"));
            });
            page.addView(row, matchWrap());
        }
        if (canEdit()) addAction(page, "＋ Добавить пункт чек-листа", () -> showAddCheckDialog(project));
        addAction(page, "← Назад к проектам", () -> showSection("projects"));
        showStage(scroll(page));
    }

    private void showCreateClientDialog() {
        EditText name = field("Имя клиента", true);
        EditText phone = field("Телефон", false);
        EditText company = field("Компания (необязательно)", false);
        EditText email = field("Электронная почта (необязательно)", false);
        EditText notes = field("Заметки (необязательно)", true);
        showForm("Новый клиент", Arrays.asList(name, phone, company, email, notes), () -> {
            JSONObject body = new JSONObject();
            try {
                body.put("name", value(name)); body.put("phone", value(phone)); body.put("company", value(company));
                body.put("email", value(email)); body.put("website", ""); body.put("address", ""); body.put("source", "");
                body.put("contactPreference", "PHONE"); body.put("status", "LEAD"); body.put("notes", value(notes));
                body.put("nextContactAction", ""); body.put("nextContactAt", JSONObject.NULL);
            } catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/clients", body), "Клиент добавлен.", () -> showSection("clients"));
        });
    }

    private void showEditClientDialog(JSONObject client) {
        EditText name = field("Имя", false); name.setText(client.optString("name", ""));
        EditText phone = field("Телефон", false); phone.setText(client.optString("phone", ""));
        EditText company = field("Компания", false); company.setText(client.optString("company", ""));
        EditText email = field("Электронная почта", false); email.setText(client.optString("email", ""));
        EditText notes = field("Заметки", true); notes.setText(client.optString("notes", ""));
        showForm("Карточка клиента", Arrays.asList(name, phone, company, email, notes), () -> {
            JSONObject body = new JSONObject();
            try { body.put("name", value(name)); body.put("phone", value(phone)); body.put("company", value(company)); body.put("email", value(email)); body.put("notes", value(notes)); }
            catch (JSONException ignored) { }
            runMutation(() -> api.patch("/api/workspace/clients/" + client.optString("id"), body), "Карточка обновлена.", () -> showSection("clients"));
        });
    }

    private void showInteractionDialog(JSONObject client) {
        EditText summary = field("Что обсудили?", true);
        showForm("Записать контакт", Arrays.asList(summary), () -> {
            JSONObject body = new JSONObject();
            try { body.put("type", "MESSAGE"); body.put("channel", "OTHER"); body.put("summary", value(summary)); body.put("occurredAt", Instant.now().toString()); }
            catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/clients/" + client.optString("id") + "/interactions", body), "Контакт добавлен.", () -> showSection("clients"));
        });
    }

    private void showCreateProjectDialog(JSONArray clients) {
        if (clients.length() == 0) {
            toast("Сначала добавьте клиента.");
            return;
        }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        Spinner clientSpinner = new Spinner(this);
        List<String> clientNames = new ArrayList<>();
        for (int i = 0; i < clients.length(); i++) clientNames.add(clients.optJSONObject(i) == null ? "Клиент" : clients.optJSONObject(i).optString("name", "Клиент"));
        clientSpinner.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, clientNames));
        form.addView(clientSpinner, new LinearLayout.LayoutParams(-1, dp(52)));
        EditText title = field("Название проекта", false);
        EditText price = field("Сумма, ₽", false); price.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText next = field("Следующий шаг (необязательно)", true);
        EditText notes = field("Заметки (необязательно)", true);
        form.addView(title, topMargin(matchWrap(), 8)); form.addView(price, topMargin(matchWrap(), 8));
        form.addView(next, topMargin(matchWrap(), 8)); form.addView(notes, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Новый проект").setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton("Создать", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String kopecks = toKopecks(value(price));
            if (value(title).isEmpty() || kopecks == null || new BigInteger(kopecks).signum() <= 0) {
                title.setError(value(title).isEmpty() ? "Введите название" : null);
                price.setError(kopecks == null ? "Введите сумму в рублях" : null);
                return;
            }
            JSONObject selected = clients.optJSONObject(clientSpinner.getSelectedItemPosition());
            JSONObject body = new JSONObject();
            try {
                body.put("clientId", selected == null ? "" : selected.optString("id")); body.put("templateId", JSONObject.NULL);
                body.put("title", value(title)); body.put("totalKopecks", kopecks); body.put("deadlineAt", JSONObject.NULL);
                body.put("nextAction", value(next)); body.put("nextActionAt", JSONObject.NULL); body.put("notes", value(notes));
            } catch (JSONException ignoredBody) { }
            dialog.dismiss();
            runMutation(() -> api.post("/api/workspace/projects", body), "Проект создан.", () -> showSection("projects"));
        }));
        dialog.show();
    }

    private void showEditProjectDialog(JSONObject project) {
        EditText title = field("Название", false); title.setText(project.optString("title", ""));
        Spinner status = spinner(new String[] {"ACCEPTED", "REVISION", "COMPLETED"}, project.optString("status", "ACCEPTED"));
        EditText next = field("Следующий шаг", true); next.setText(project.optString("nextAction", ""));
        EditText notes = field("Заметки", true); notes.setText(project.optString("notes", ""));
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(title, matchWrap()); form.addView(status, topMargin(matchWrap(), 8)); form.addView(next, topMargin(matchWrap(), 8)); form.addView(notes, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Изменить проект").setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); body.put("status", status.getSelectedItem().toString()); body.put("nextAction", value(next)); body.put("notes", value(notes)); }
            catch (JSONException ignoredBody) { }
            dialog.dismiss();
            runMutation(() -> api.patch("/api/workspace/projects/" + project.optString("id"), body), "Проект обновлён.", () -> showSection("projects"));
        }));
        dialog.show();
    }

    private void showPaymentDialog(JSONObject project) {
        EditText amount = field("Сумма, ₽", false); amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText note = field("Комментарий (необязательно)", true);
        Spinner kind = spinner(new String[] {"ADVANCE", "PARTIAL", "FINAL"}, "PARTIAL");
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(amount, matchWrap()); form.addView(kind, topMargin(matchWrap(), 8)); form.addView(note, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Добавить оплату").setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String kopecks = toKopecks(value(amount));
            if (kopecks == null || new BigInteger(kopecks).signum() <= 0) { amount.setError("Введите положительную сумму"); return; }
            JSONObject body = new JSONObject();
            try { body.put("amountKopecks", kopecks); body.put("kind", kind.getSelectedItem().toString()); body.put("paidAt", LocalDate.now().toString()); body.put("note", value(note)); }
            catch (JSONException ignoredBody) { }
            dialog.dismiss();
            runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/payments", body), "Оплата записана.", () -> showSection("finance"));
        }));
        dialog.show();
    }

    private void showExpenseDialog(JSONObject project) {
        EditText title = field("За что расход?", false);
        EditText amount = field("Сумма, ₽", false); amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        showForm("Добавить расход", Arrays.asList(title, amount), () -> {
            String kopecks = toKopecks(value(amount));
            if (value(title).isEmpty() || kopecks == null || new BigInteger(kopecks).signum() <= 0) { toast("Заполните описание и положительную сумму."); return; }
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); body.put("amountKopecks", kopecks); body.put("spentAt", LocalDate.now().toString()); }
            catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/expenses", body), "Расход записан.", () -> showSection("finance"));
        });
    }

    private void showAddCheckDialog(JSONObject project) {
        EditText title = field("Название пункта", false);
        showForm("Новый пункт чек-листа", Arrays.asList(title), () -> {
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); } catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/checks", body), "Пункт добавлен.", () -> showSection("projects"));
        });
    }

    private void renderPrices(JSONObject result) {
        JSONArray items = array(result, "items");
        LinearLayout page = pageWithHeading("Цены и сроки", "Тот же публичный прайс сайта");
        if (canEdit()) addAction(page, "＋ Добавить услугу", this::showCreatePriceDialog);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i); if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(item.optString("title", "Услуга"), 18, palette.text, true), matchWrap());
            card.addView(label(item.optString("category", "") + " · " + money(item.optString("priceKopecks", "0")) + (item.optBoolean("active", true) ? "" : " · скрыта"), 14, palette.muted, false), topMargin(matchWrap(), 5));
            if (!item.optString("description", "").isEmpty()) card.addView(label(item.optString("description"), 14, palette.text, false), topMargin(matchWrap(), 5));
            if (!item.optString("estimatedTime", "").isEmpty()) card.addView(label("Срок: " + item.optString("estimatedTime"), 14, palette.muted, false), topMargin(matchWrap(), 4));
            if (canEdit()) addCardAction(card, "Изменить цену и видимость", () -> showEditPriceDialog(item));
            page.addView(card, matchWrap());
        }
        showStage(scroll(page));
    }

    private void showCreatePriceDialog() {
        EditText title = field("Название услуги", false);
        EditText category = field("Категория", false); category.setText("Сайты на шаблоне");
        EditText price = field("Цена, ₽", false); price.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText description = field("Описание", true);
        EditText time = field("Срок выполнения", false);
        showForm("Новая услуга", Arrays.asList(title, category, price, description, time), () -> {
            String kopecks = toKopecks(value(price));
            if (value(title).isEmpty() || value(category).isEmpty() || kopecks == null || new BigInteger(kopecks).signum() <= 0) { toast("Проверьте название, категорию и цену."); return; }
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); body.put("category", value(category)); body.put("description", value(description)); body.put("priceKopecks", kopecks); body.put("promotionPriceKopecks", JSONObject.NULL); body.put("promotionEndsOn", JSONObject.NULL); body.put("estimatedTime", value(time)); body.put("active", true); body.put("position", 0); }
            catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/service-prices", body), "Услуга добавлена.", () -> showSection("prices"));
        });
    }

    private void showEditPriceDialog(JSONObject item) {
        EditText price = field("Цена, ₽", false); price.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        price.setText(fromKopecks(item.optString("priceKopecks", "0")));
        CheckBox active = new CheckBox(this); active.setText("Показывать на сайте"); active.setTextColor(palette.text); active.setChecked(item.optBoolean("active", true));
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(price, matchWrap()); form.addView(active, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(item.optString("title", "Услуга")).setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String kopecks = toKopecks(value(price)); if (kopecks == null || new BigInteger(kopecks).signum() <= 0) { price.setError("Введите положительную цену"); return; }
            JSONObject body = new JSONObject();
            try { body.put("priceKopecks", kopecks); body.put("active", active.isChecked()); }
            catch (JSONException ignoredBody) { }
            dialog.dismiss(); runMutation(() -> api.patch("/api/workspace/service-prices/" + item.optString("id"), body), "Цена обновлена.", () -> showSection("prices"));
        })); dialog.show();
    }

    private void renderReviews(JSONObject result) {
        JSONArray items = array(result, "items");
        LinearLayout page = pageWithHeading("Отзывы", "Модерация отзывов с сайта");
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i); if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(item.optString("displayName", "Автор"), 17, palette.text, true), matchWrap());
            card.addView(label(item.optString("reviewText", ""), 15, palette.text, false), topMargin(matchWrap(), 6));
            card.addView(label("Статус: " + item.optString("status", "") + (item.optBoolean("publicationConsent") ? " · есть согласие" : " · нет согласия на публикацию"), 13, palette.muted, false), topMargin(matchWrap(), 7));
            LinearLayout actions = horizontal();
            Button approve = button("Опубликовать", palette.accent, true);
            Button reject = button("Отклонить", palette.raised, false); reject.setTextColor(palette.text);
            actions.addView(approve, new LinearLayout.LayoutParams(0, dp(44), 1f));
            LinearLayout.LayoutParams rejectParams = new LinearLayout.LayoutParams(0, dp(44), 1f); rejectParams.leftMargin = dp(8);
            actions.addView(reject, rejectParams);
            approve.setEnabled(item.optBoolean("publicationConsent"));
            approve.setOnClickListener(view -> updateReview(item, "PUBLISHED"));
            reject.setOnClickListener(view -> updateReview(item, "REJECTED"));
            card.addView(actions, topMargin(matchWrap(), 10));
            page.addView(card, matchWrap());
        }
        if (items.length() == 0) page.addView(emptyText("Новых отзывов пока нет."), matchWrap());
        showStage(scroll(page));
    }

    private void updateReview(JSONObject item, String status) {
        JSONObject body = new JSONObject(); try { body.put("status", status); } catch (JSONException ignored) { }
        runMutation(() -> api.patch("/api/workspace/public-reviews/" + item.optString("id"), body), status.equals("PUBLISHED") ? "Отзыв опубликован." : "Отзыв отклонён.", () -> showSection("reviews"));
    }

    private void renderPortfolio(JSONObject result) {
        JSONArray items = array(result, "items");
        LinearLayout page = pageWithHeading("Портфолио", "Работы, опубликованные на сайте");
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i); if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(item.optString("title", "Работа"), 18, palette.text, true), matchWrap());
            card.addView(label(item.optString("badge", "Проект") + (item.optBoolean("active", true) ? " · опубликована" : " · скрыта"), 14, palette.muted, false), topMargin(matchWrap(), 4));
            card.addView(label(item.optString("description", ""), 14, palette.text, false), topMargin(matchWrap(), 6));
            JSONArray highlights = array(item, "highlights");
            if (highlights.length() > 0) {
                StringBuilder list = new StringBuilder();
                for (int j = 0; j < highlights.length(); j++) { if (j > 0) list.append(" · "); list.append(highlights.optString(j)); }
                card.addView(label(list.toString(), 13, palette.muted, false), topMargin(matchWrap(), 5));
            }
            if (canEdit()) addCardAction(card, item.optBoolean("active", true) ? "Скрыть с сайта" : "Опубликовать", () -> {
                JSONObject body = new JSONObject(); try { body.put("active", !item.optBoolean("active", true)); } catch (JSONException ignored) { }
                runMutation(() -> api.patch("/api/workspace/portfolio/" + item.optString("id"), body), "Портфолио обновлено.", () -> showSection("portfolio"));
            });
            page.addView(card, matchWrap());
        }
        showStage(scroll(page));
    }

    private void renderAnnouncement(JSONObject result) {
        JSONObject current = result.optJSONObject("announcement");
        if (current == null) current = new JSONObject();
        LinearLayout page = pageWithHeading("Вывеска на главной", "Публичное объявление сайта, синхронизировано с сервером");
        Switch enabled = new Switch(this); enabled.setText("Показывать объявление"); enabled.setTextColor(palette.text); enabled.setChecked(current.optBoolean("enabled", false));
        EditText text = field("Текст вывески", true); text.setText(current.optString("text", ""));
        EditText target = field("Окончание, Москва: ГГГГ-ММ-ДДTчч:мм", false); target.setText(moscowLocalFromIso(current.optString("targetAt", "")));
        Spinner after = spinner(new String[] {"show-complete", "hide"}, current.optString("afterDeadline", "show-complete"));
        LinearLayout card = cardBox(); card.addView(enabled, matchWrap()); card.addView(text, topMargin(matchWrap(), 10)); card.addView(target, topMargin(matchWrap(), 10)); card.addView(after, topMargin(matchWrap(), 10));
        page.addView(card, matchWrap());
        if (canEdit()) addAction(page, "Сохранить вывеску", () -> {
            String local = value(target);
            if (!local.isEmpty() && !local.matches("\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}")) { target.setError("Формат: 2026-12-30T18:00"); return; }
            JSONObject body = new JSONObject();
            try { body.put("enabled", enabled.isChecked()); body.put("text", value(text)); body.put("targetLocal", local.isEmpty() ? JSONObject.NULL : local); body.put("afterDeadline", after.getSelectedItem().toString()); }
            catch (JSONException ignored) { }
            runMutation(() -> api.put("/api/workspace/homepage-announcement", body), "Вывеска сохранена.", () -> showSection("announcement"));
        });
        showStage(scroll(page));
    }

    private void renderTemplates(JSONObject result) {
        JSONArray items = array(result, "templates");
        LinearLayout page = pageWithHeading("Шаблоны проектов", "Задачи, проверки и этапы для быстрого старта");
        if (canEdit()) addAction(page, "＋ Новый шаблон", this::showCreateTemplateDialog);
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i); if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(item.optString("title", "Шаблон"), 18, palette.text, true), matchWrap());
            card.addView(label(item.optString("description", ""), 14, palette.muted, false), topMargin(matchWrap(), 4));
            card.addView(label("Задач: " + array(item, "taskTitles").length() + " · Проверок: " + array(item, "checkTitles").length() + " · Этапов: " + array(item, "stageTitles").length(), 14, palette.text, false), topMargin(matchWrap(), 6));
            if (canEdit()) {
                LinearLayout actions = horizontal();
                Button rename = button("Переименовать", palette.raised, false); rename.setTextColor(palette.text);
                Button delete = button("Удалить", palette.danger, true);
                actions.addView(rename, new LinearLayout.LayoutParams(0, dp(44), 1f));
                LinearLayout.LayoutParams delParams = new LinearLayout.LayoutParams(0, dp(44), 1f); delParams.leftMargin = dp(8); actions.addView(delete, delParams);
                rename.setOnClickListener(view -> showRenameTemplate(item));
                delete.setOnClickListener(view -> confirmDeleteTemplate(item));
                card.addView(actions, topMargin(matchWrap(), 10));
            }
            page.addView(card, matchWrap());
        }
        showStage(scroll(page));
    }

    private void showCreateTemplateDialog() {
        EditText title = field("Название шаблона", false);
        EditText description = field("Описание", true);
        EditText tasks = field("Названия задач — по одной на строку", true);
        EditText checks = field("Пункты чек-листа — по одному на строку", true);
        EditText stages = field("Этапы — по одному на строку (необязательно)", true);
        showForm("Новый шаблон", Arrays.asList(title, description, tasks, checks, stages), () -> {
            JSONArray taskList = lines(value(tasks)); JSONArray checkList = lines(value(checks)); JSONArray stageList = lines(value(stages));
            if (value(title).isEmpty() || taskList.length() == 0 || checkList.length() == 0) { toast("Укажите название и хотя бы одну задачу и проверку."); return; }
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); body.put("description", value(description)); body.put("taskTitles", taskList); body.put("checkTitles", checkList); body.put("stageTitles", stageList); }
            catch (JSONException ignored) { }
            runMutation(() -> api.post("/api/workspace/templates", body), "Шаблон создан.", () -> showSection("templates"));
        });
    }

    private void showRenameTemplate(JSONObject item) {
        EditText title = field("Название", false); title.setText(item.optString("title", ""));
        EditText description = field("Описание", true); description.setText(item.optString("description", ""));
        showForm("Изменить шаблон", Arrays.asList(title, description), () -> {
            JSONObject body = new JSONObject(); try { body.put("title", value(title)); body.put("description", value(description)); } catch (JSONException ignored) { }
            runMutation(() -> api.patch("/api/workspace/templates/" + item.optString("id"), body), "Шаблон обновлён.", () -> showSection("templates"));
        });
    }

    private void confirmDeleteTemplate(JSONObject item) {
        new AlertDialog.Builder(this).setTitle("Удалить шаблон?").setMessage(item.optString("title", "Шаблон"))
            .setNegativeButton("Отмена", null).setPositiveButton("Удалить", (dialog, which) ->
                runMutation(() -> api.delete("/api/workspace/templates/" + item.optString("id")), "Шаблон удалён.", () -> showSection("templates"))).show();
    }

    private void renderTeam(JSONObject result) {
        JSONArray users = array(result, "users");
        LinearLayout page = pageWithHeading("Команда", "Управление доступом к существующей админке");
        addAction(page, "＋ Добавить сотрудника", this::showCreateUserDialog);
        for (int i = 0; i < users.length(); i++) {
            JSONObject item = users.optJSONObject(i); if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(item.optString("username", "Пользователь"), 18, palette.text, true), matchWrap());
            card.addView(label(roleLabel(item.optString("role", "")) + (item.optBoolean("active", true) ? " · активен" : " · отключён"), 14, palette.muted, false), topMargin(matchWrap(), 5));
            if (!item.optBoolean("isEnvironmentOwner", false)) addCardAction(card, item.optBoolean("active", true) ? "Отключить вход" : "Включить вход", () -> {
                JSONObject body = new JSONObject(); try { body.put("active", !item.optBoolean("active", true)); } catch (JSONException ignored) { }
                runMutation(() -> api.patch("/api/workspace/team/users/" + item.optString("id"), body), "Доступ обновлён.", () -> showSection("team"));
            });
            page.addView(card, matchWrap());
        }
        showStage(scroll(page));
    }

    private void showCreateUserDialog() {
        EditText usernameField = field("Логин (латиница)", false);
        EditText passwordField = field("Временный пароль (от 12 символов)", false); passwordField.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        Spinner roleSpinner = spinner(new String[] {"EDITOR", "FINANCE", "VIEWER"}, "EDITOR");
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(usernameField, matchWrap()); form.addView(passwordField, topMargin(matchWrap(), 8)); form.addView(roleSpinner, topMargin(matchWrap(), 8));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Новый сотрудник").setView(form).setNegativeButton("Отмена", null).setPositiveButton("Создать", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            if (value(usernameField).length() < 3 || value(passwordField).length() < 12) { toast("Логин — от 3 символов, пароль — от 12."); return; }
            JSONObject body = new JSONObject(); try { body.put("username", value(usernameField)); body.put("password", value(passwordField)); body.put("role", roleSpinner.getSelectedItem().toString()); } catch (JSONException ignoredBody) { }
            passwordField.setText(""); dialog.dismiss();
            runMutation(() -> api.post("/api/workspace/team/users", body), "Сотрудник добавлен.", () -> showSection("team"));
        })); dialog.show();
    }

    private void renderActivity(JSONObject result) {
        JSONArray events = array(result, "events");
        LinearLayout page = pageWithHeading("Журнал действий", "Последние изменения рабочей зоны");
        for (int i = 0; i < events.length(); i++) {
            JSONObject item = events.optJSONObject(i); if (item == null) continue;
            addInfoCard(page, item.optString("summary", item.optString("action", "Изменение")),
                item.optString("actorUsername", "") + " · " + dateText(item.optString("createdAt", "")));
        }
        if (events.length() == 0) page.addView(emptyText("Записей пока нет."), matchWrap());
        showStage(scroll(page));
    }

    private void showSettingsScreen() {
        if (!unlocked || !appSettings.hasPin()) return;
        toolbarTitle.setText("Настройки"); toolbarAction.setText("Назад"); toolbarAction.setOnClickListener(view -> showSection(currentSection));
        navScroll.setVisibility(View.GONE);
        SettingsScreen screen = new SettingsScreen(this, appSettings, palette, new SettingsScreen.Listener() {
            @Override public void onChangePinRequested() { securityDialogs().requestCurrentPin(() -> securityDialogs().showNewPinDialog(NativeAdminActivity.this::showSettingsScreen)); }
            @Override public void onDisablePinRequested() { securityDialogs().requestCurrentPin(() -> securityDialogs().confirmDisablePin(() -> { unlocked = true; showSection(currentSection); })); }
            @Override public void onBiometricChanged(boolean enabled) { if (enabled) biometricAccess.authenticateForEnable(); else { appSettings.setBiometricEnabled(false); showSettingsScreen(); } }
            @Override public void onAutoLockChanged(long durationMillis) { appSettings.setAutoLockMillis(durationMillis); scheduleInactivityLock(); showSettingsScreen(); }
            @Override public void onThemeChanged(String themeId) { appSettings.setThemeId(themeId); palette = ThemePalette.fromId(themeId); applySystemTheme(); showSettingsScreen(); }
            @Override public void onLockNowRequested() { lockWorkspace(); }
            @Override public boolean canUseBiometrics() { return biometricAccess.isAvailable(); }
        });
        showStage(screen);
    }

    private PinSecurityDialogs securityDialogs() { return new PinSecurityDialogs(this, appSettings, palette); }

    private void logout() {
        if (!unlocked) return;
        new AlertDialog.Builder(this).setTitle("Выйти из админки?").setMessage("Защищённая серверная сессия будет завершена.")
            .setNegativeButton("Остаться", null).setPositiveButton("Выйти", (dialog, which) -> {
                showBusy("Завершаем сессию…");
                runApi(() -> api.post("/api/auth/logout", new JSONObject()), result -> {
                    api.clearSession(); username = ""; role = ""; showLogin("");
                }, exception -> { api.clearSession(); username = ""; role = ""; showLogin("Сессия на устройстве очищена."); });
            }).show();
    }

    private void runMutation(Callable<JSONObject> request, String success, Runnable reload) {
        showBusy("Сохраняем…");
        runApi(request, result -> { toast(success); reload.run(); }, this::showSectionError);
    }

    private void runApi(Callable<JSONObject> request, Consumer<JSONObject> success, Consumer<Exception> failure) {
        network.execute(() -> {
            try {
                JSONObject result = request.call();
                mainHandler.post(() -> success.accept(result));
            } catch (Exception exception) {
                mainHandler.post(() -> failure.accept(exception));
            }
        });
    }

    private void handleSessionFailure(Exception exception) {
        if (exception instanceof AdminApiClient.ApiException && ((AdminApiClient.ApiException) exception).statusCode == 401) {
            showLogin("Сессия завершена. Войдите снова.");
        } else {
            showLogin("Не получилось проверить сессию: " + errorMessage(exception));
        }
    }

    private void showSectionError(Exception exception) {
        if (exception instanceof AdminApiClient.ApiException && ((AdminApiClient.ApiException) exception).statusCode == 401) {
            username = ""; role = ""; unlocked = false; showLogin("Сессия завершена. Войдите снова."); return;
        }
        if (exception instanceof AdminApiClient.ApiException && ((AdminApiClient.ApiException) exception).statusCode == 403) {
            showMessagePage("Недостаточно прав", errorMessage(exception) + "\n\nДоступ определяется ролью на сервере."); return;
        }
        showMessagePage("Не удалось загрузить данные", errorMessage(exception));
    }

    private void showBusy(String message) {
        if (progress != null) progress.setVisibility(View.VISIBLE);
        if (stage != null) {
            LinearLayout page = pageColumn(); page.setGravity(Gravity.CENTER);
            ProgressBar spinner = new ProgressBar(this); page.addView(spinner, new LinearLayout.LayoutParams(dp(42), dp(42)));
            TextView text = label(message, 15, palette.muted, false); text.setGravity(Gravity.CENTER);
            LinearLayout.LayoutParams params = wrap(); params.topMargin = dp(12); page.addView(text, params);
            showStage(page);
        }
    }

    private void showMessagePage(String heading, String message) {
        navScroll.setVisibility(unlocked ? View.VISIBLE : View.GONE);
        if (!unlocked) toolbar.setVisibility(View.VISIBLE);
        LinearLayout page = pageColumn(); page.setGravity(Gravity.CENTER_VERTICAL); page.setPadding(dp(24), dp(28), dp(24), dp(28));
        page.addView(sectionHeading(heading, ""), matchWrap());
        page.addView(label(message, 15, palette.muted, false), topMargin(matchWrap(), 10));
        Button retry = button("Повторить", palette.accent, true);
        LinearLayout.LayoutParams retryParams = matchWrap(); retryParams.topMargin = dp(16); page.addView(retry, retryParams);
        retry.setOnClickListener(view -> { if (unlocked) showSection(currentSection); else showLogin(""); });
        showStage(page);
    }

    private void applySystemTheme() {
        if (root == null) return;
        root.setBackgroundColor(palette.background); stage.setBackgroundColor(palette.background); toolbar.setBackgroundColor(palette.card);
        toolbarTitle.setTextColor(palette.text);
        getWindow().setStatusBarColor(palette.background); getWindow().setNavigationBarColor(palette.background);
        int flags = getWindow().getDecorView().getSystemUiVisibility();
        if (palette.lightSystemBars) flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        else flags &= ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        getWindow().getDecorView().setSystemUiVisibility(flags);
    }

    private void scheduleInactivityLock() {
        mainHandler.removeCallbacks(inactivityLock);
        long timeout = appSettings.getAutoLockMillis();
        if (unlocked && timeout > 0) mainHandler.postDelayed(inactivityLock, timeout);
    }

    private void lockWorkspace() {
        if (!unlocked || !appSettings.hasPin()) return;
        unlocked = false;
        appSettings.setBackgroundAt(System.currentTimeMillis());
        showGate(false);
    }

    @Override public void onUserInteraction() {
        super.onUserInteraction();
        if (unlocked) scheduleInactivityLock();
    }

    @Override protected void onPause() {
        if (unlocked) appSettings.setBackgroundAt(System.currentTimeMillis());
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        if (unlocked) {
            long since = appSettings.getBackgroundAt();
            long timeout = appSettings.getAutoLockMillis();
            if (appSettings.hasPin() && timeout > 0 && since > 0 && System.currentTimeMillis() - since >= timeout) lockWorkspace();
            else scheduleInactivityLock();
        }
    }

    @Override protected void onDestroy() {
        mainHandler.removeCallbacks(inactivityLock);
        network.shutdownNow();
        super.onDestroy();
    }

    private boolean canEdit() { return "OWNER".equals(role) || "EDITOR".equals(role); }
    private boolean canFinance() { return "OWNER".equals(role) || "FINANCE".equals(role); }

    private String sectionTitle(String id) {
        for (int i = 0; i < SECTION_IDS.length; i++) if (SECTION_IDS[i].equals(id)) return SECTION_LABELS[i];
        return id;
    }

    private LinearLayout pageWithHeading(String title, String subtitle) {
        LinearLayout page = pageColumn(); page.addView(sectionHeading(title, subtitle), matchWrap()); return page;
    }

    private LinearLayout sectionHeading(String title, String subtitle) {
        LinearLayout block = new LinearLayout(this); block.setOrientation(LinearLayout.VERTICAL); block.setPadding(0, 0, 0, dp(10));
        TextView heading = label(title, 27, palette.text, true); heading.setTypeface(Typeface.SERIF, Typeface.BOLD); block.addView(heading, matchWrap());
        if (subtitle != null && !subtitle.isEmpty()) block.addView(label(subtitle, 14, palette.muted, false), topMargin(matchWrap(), 3));
        return block;
    }

    private LinearLayout pageColumn() {
        LinearLayout page = new LinearLayout(this); page.setOrientation(LinearLayout.VERTICAL); page.setPadding(dp(18), dp(16), dp(18), dp(28)); return page;
    }

    private ScrollView scroll(View child) {
        ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.setVerticalScrollBarEnabled(false); scroll.setBackgroundColor(palette.background); scroll.addView(child, new ScrollView.LayoutParams(-1, -2)); return scroll;
    }

    private void showStage(View view) {
        if (stage == null) return;
        stage.removeAllViews(); stage.addView(view, new FrameLayout.LayoutParams(-1, -1));
        if (progress != null) progress.setVisibility(View.GONE);
    }

    private LinearLayout cardBox() {
        LinearLayout card = new LinearLayout(this); card.setOrientation(LinearLayout.VERTICAL); card.setPadding(dp(15), dp(14), dp(15), dp(14));
        card.setBackground(shape(palette.card, palette.border, dp(16), dp(1)));
        LinearLayout.LayoutParams params = matchWrap(); params.bottomMargin = dp(10); card.setLayoutParams(params); return card;
    }

    private LinearLayout metric(String title, String value) {
        LinearLayout card = cardBox(); card.addView(label(title, 13, palette.muted, false), matchWrap());
        card.addView(label(value, 20, palette.text, true), topMargin(matchWrap(), 5)); return card;
    }

    private void addInfoCard(LinearLayout page, String title, String subtitle) {
        LinearLayout card = cardBox(); card.addView(label(title, 15, palette.text, true), matchWrap());
        if (subtitle != null && !subtitle.isEmpty()) card.addView(label(subtitle, 13, palette.muted, false), topMargin(matchWrap(), 4));
        page.addView(card, matchWrap());
    }

    private void addSectionLabel(LinearLayout page, String title) {
        TextView label = label(title, 18, palette.text, true); label.setTypeface(Typeface.SERIF, Typeface.BOLD);
        LinearLayout.LayoutParams params = matchWrap(); params.topMargin = dp(14); params.bottomMargin = dp(8); page.addView(label, params);
    }

    private void addAction(LinearLayout page, String title, Runnable action) {
        Button button = button(title, palette.accent, true); LinearLayout.LayoutParams params = matchWrap(); params.bottomMargin = dp(10);
        page.addView(button, params); button.setOnClickListener(view -> action.run());
    }

    private void addCardAction(LinearLayout card, String title, Runnable action) {
        Button button = button(title, palette.raised, false); button.setTextColor(palette.text);
        card.addView(button, topMargin(matchWrap(), 10)); button.setOnClickListener(view -> action.run());
    }

    private TextView emptyText(String message) { TextView text = label(message, 15, palette.muted, false); text.setPadding(dp(4), dp(16), dp(4), dp(18)); return text; }

    private TextView label(String text, int size, int color, boolean bold) {
        TextView view = new TextView(this); view.setText(text); view.setTextSize(size); view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD); view.setGravity(Gravity.CENTER_VERTICAL); return view;
    }

    private EditText field(String hint, boolean multiline) {
        EditText input = new EditText(this); input.setHint(hint); input.setHintTextColor(palette.muted); input.setTextColor(palette.text); input.setTextSize(15);
        input.setPadding(dp(13), dp(10), dp(13), dp(10)); input.setBackground(shape(palette.raised, palette.border, dp(12), dp(1)));
        if (multiline) { input.setSingleLine(false); input.setMinLines(2); input.setGravity(Gravity.TOP | Gravity.START); input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); }
        else { input.setSingleLine(true); input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES); }
        return input;
    }

    private Button button(String title, int fill, boolean accentText) {
        Button button = new Button(this); button.setText(title); button.setAllCaps(false); button.setTextSize(14);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD); button.setTextColor(accentText ? Color.WHITE : palette.text);
        button.setPadding(dp(12), 0, dp(12), 0); button.setBackground(shape(fill, fill, dp(13), 0)); return button;
    }

    private Spinner spinner(String[] values, String selected) {
        Spinner spinner = new Spinner(this);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, values);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item); spinner.setAdapter(adapter);
        spinner.setBackground(shape(palette.raised, palette.border, dp(12), dp(1)));
        for (int i = 0; i < values.length; i++) if (values[i].equals(selected)) spinner.setSelection(i);
        return spinner;
    }

    private void showForm(String title, List<EditText> fields, Runnable submit) {
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        for (EditText field : fields) { LinearLayout.LayoutParams params = matchWrap(); if (form.getChildCount() > 0) params.topMargin = dp(8); form.addView(field, params); }
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(title).setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> { dialog.dismiss(); submit.run(); }));
        dialog.show();
    }

    private LinearLayout horizontal() { LinearLayout row = new LinearLayout(this); row.setOrientation(LinearLayout.HORIZONTAL); row.setGravity(Gravity.CENTER_VERTICAL); return row; }
    private GradientDrawable shape(int fill, int stroke, int radius, int width) { GradientDrawable drawable = new GradientDrawable(); drawable.setColor(fill); drawable.setCornerRadius(radius); if (width > 0) drawable.setStroke(width, stroke); return drawable; }
    private LinearLayout.LayoutParams matchWrap() { return new LinearLayout.LayoutParams(-1, -2); }
    private LinearLayout.LayoutParams wrap() { return new LinearLayout.LayoutParams(-1, -2); }
    private LinearLayout.LayoutParams topMargin(LinearLayout.LayoutParams params, int margin) { params.topMargin = dp(margin); return params; }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private String value(EditText input) { return input.getText().toString().trim(); }

    private void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_SHORT).show(); }

    private JSONArray array(JSONObject object, String key) { JSONArray value = object == null ? null : object.optJSONArray(key); return value == null ? new JSONArray() : value; }
    private BigInteger big(String value) { try { return new BigInteger(value == null || value.isEmpty() ? "0" : value); } catch (Exception ignored) { return BigInteger.ZERO; } }
    private long number(String value) { try { return Long.parseLong(value); } catch (Exception ignored) { return 0L; } }
    private BigInteger sum(JSONArray list, String key) { BigInteger total = BigInteger.ZERO; for (int i = 0; i < list.length(); i++) { JSONObject item = list.optJSONObject(i); if (item != null) total = total.add(big(item.optString(key, "0"))); } return total; }
    private BigInteger totalPayments(JSONArray payments) { return sum(payments, "amountKopecks"); }

    private String money(String kopecks) {
        BigInteger total = big(kopecks); BigInteger[] parts = total.abs().divideAndRemainder(BigInteger.valueOf(100));
        String rubles = java.text.NumberFormat.getIntegerInstance(new Locale("ru", "RU")).format(parts[0]);
        return (total.signum() < 0 ? "−" : "") + rubles + (parts[1].signum() == 0 ? " ₽" : String.format(Locale.ROOT, ",%02d ₽", parts[1].intValue()));
    }

    private String toKopecks(String value) {
        try { return new BigDecimal(value.replace(',', '.').replace(" ", "")).movePointRight(2).setScale(0, RoundingMode.UNNECESSARY).toPlainString(); }
        catch (Exception exception) { return null; }
    }

    private String fromKopecks(String value) { try { return new BigDecimal(value).movePointLeft(2).stripTrailingZeros().toPlainString(); } catch (Exception ignored) { return ""; } }
    private String statusLabel(String status) { switch (status) { case "ACCEPTED": return "В работе"; case "REVISION": return "На доработке"; case "COMPLETED": return "Завершён"; default: return status; } }
    private String clientStatusLabel(String status) { switch (status) { case "LEAD": return "Новый"; case "ACTIVE": return "Активный"; case "PAUSED": return "На паузе"; case "ARCHIVED": return "Архив"; default: return status; } }
    private String paymentKind(String kind) { switch (kind) { case "ADVANCE": return "аванс"; case "FINAL": return "финальный платёж"; default: return "платёж"; } }
    private String taskStatus(String status) { switch (status) { case "IN_PROGRESS": return "В работе"; case "WAITING_CLIENT": return "Ждём клиента"; case "DONE": return "Готово"; default: return "К выполнению"; } }
    private String taskStatusChoice(String status) { return taskStatus(status); }
    private String taskStatusValue(String choice) {
        switch (choice) { case "В работе": return "IN_PROGRESS"; case "Ждём клиента": return "WAITING_CLIENT"; case "Готово": return "DONE"; default: return "TODO"; }
    }
    private String taskPriority(String priority) { switch (priority) { case "LOW": return "Низкий приоритет"; case "HIGH": return "Высокий приоритет"; default: return "Обычный приоритет"; } }
    private String taskPriorityChoice(String priority) { switch (priority) { case "LOW": return "Низкий"; case "HIGH": return "Высокий"; default: return "Обычный"; } }
    private String taskPriorityValue(String choice) { switch (choice) { case "Низкий": return "LOW"; case "Высокий": return "HIGH"; default: return "NORMAL"; } }
    private String taskNextStatus(String status) { switch (status) { case "TODO": return "IN_PROGRESS"; case "WAITING_CLIENT": return "IN_PROGRESS"; case "IN_PROGRESS": return "DONE"; default: return "TODO"; } }
    private String taskNextAction(String status) { switch (status) { case "TODO": return "Начать"; case "WAITING_CLIENT": return "Продолжить"; case "IN_PROGRESS": return "Завершить"; default: return "Вернуть в работу"; } }
    private String roleLabel(String role) { switch (role) { case "OWNER": return "Владелец"; case "EDITOR": return "Редактор"; case "FINANCE": return "Финансы"; case "VIEWER": return "Просмотр"; default: return role; } }
    private String dateText(String date) { if (date == null || date.isEmpty() || "null".equals(date)) return "—"; return date.length() >= 10 ? date.substring(0, 10) : date; }
    private String dueSuffix(String date) { return date == null || date.isEmpty() || "null".equals(date) ? "" : " · до " + dateText(date); }
    private String noteSuffix(String note) { return note == null || note.trim().isEmpty() ? "" : " · " + note; }

    private String errorMessage(Exception exception) {
        if (exception instanceof AdminApiClient.ApiException) return exception.getMessage();
        String message = exception.getMessage(); return message == null || message.trim().isEmpty() ? "Проверьте интернет-соединение и повторите попытку." : message;
    }

    private JSONArray lines(String text) { JSONArray list = new JSONArray(); for (String line : text.split("\\r?\\n")) { String clean = line.trim(); if (!clean.isEmpty()) list.put(clean); } return list; }

    private String moscowLocalFromIso(String iso) {
        if (iso == null || iso.isEmpty() || "null".equals(iso)) return "";
        try { return DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm").withZone(ZoneId.of("Europe/Moscow")).format(Instant.parse(iso)); }
        catch (Exception ignored) { return ""; }
    }
}
