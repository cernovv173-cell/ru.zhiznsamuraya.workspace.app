package ru.zhiznsamuraya.workspace.app;

import android.Manifest;
import android.app.AlertDialog;
import android.app.DatePickerDialog;
import android.app.TimePickerDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.fragment.app.FragmentActivity;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Locale;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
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
        "overview", "projects", "tasks", "search", "sync", "clients", "finance", "prices", "reviews",
        "portfolio", "announcement", "templates", "team", "activity"
    };
    private static final String[] SECTION_LABELS = {
        "Обзор", "Проекты", "Задачи", "Поиск", "Синхронизация", "Клиенты", "Финансы", "Цены", "Отзывы",
        "Портфолио", "Вывеска", "Шаблоны", "Команда", "Журнал"
    };
    private final ExecutorService network = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable inactivityLock = this::lockWorkspace;
    private final Map<String, Runnable> draftSaveTasks = new HashMap<>();
    private AppSettings appSettings;
    private ThemePalette palette;
    private AdminSessionStore sessionStore;
    private WorkspaceOfflineStore offlineStore;
    private AdminApiClient api;
    private BiometricAccess biometricAccess;
    private ActivityResultLauncher<String[]> attachmentPicker;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback connectivityCallback;
    private String attachmentProjectId = "";
    private String attachmentContextType = "PROJECT";
    private String attachmentContextId = "";
    private String attachmentCaption = "";
    private String activeDraftKey;
    private boolean syncingOutbox;
    private LinearLayout root;
    private LinearLayout toolbar;
    private TextView toolbarTitle;
    private Button toolbarAction;
    private TextView syncBanner;
    private LinearLayout navScroll;
    private LinearLayout navRow;
    private FrameLayout stage;
    private ProgressBar progress;
    private String username = "";
    private String role = "";
    private String currentSection = "overview";
    private String taskStatusFilter = "ALL";
    private String taskPriorityFilter = "ALL";
    private String taskDateFilter = "ALL";
    private String taskSortOrder = "DUE";
    private JSONObject notificationWorkspaceBaseline;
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
        offlineStore = new WorkspaceOfflineStore(this);
        attachmentPicker = registerForActivityResult(new ActivityResultContracts.OpenDocument(), this::uploadSelectedAttachment);
        try {
            api = new AdminApiClient(this, sessionStore, offlineStore);
        } catch (Exception exception) {
            api = null;
        }
        buildScaffold();
        createBiometricAccess();
        AdminNotifications.ensureChannels(this);
        AdminNotifications.scheduleDailyTaskReminder(this, appSettings);
        registerConnectivityMonitor();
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

        syncBanner = label("", 13, Color.WHITE, true);
        syncBanner.setPadding(dp(16), dp(9), dp(16), dp(9));
        syncBanner.setBackground(shape(palette.accent, palette.accent, dp(0), 0));
        syncBanner.setVisibility(View.GONE);
        syncBanner.setOnClickListener(view -> showSyncScreen());
        root.addView(syncBanner, new LinearLayout.LayoutParams(-1, -2));

        navScroll = new LinearLayout(this);
        navScroll.setOrientation(LinearLayout.HORIZONTAL);
        navScroll.setPadding(dp(12), dp(7), dp(12), dp(7));
        navScroll.setVisibility(View.GONE);
        navRow = new LinearLayout(this);
        navRow.setOrientation(LinearLayout.VERTICAL);
        navScroll.addView(navRow, new LinearLayout.LayoutParams(-1, -2));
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
        attemptQueuedSync();
    }

    private void buildNavigation() {
        navRow.removeAllViews();
        Button selector = button("РАЗДЕЛ  ·  " + sectionTitle(currentSection) + "  ▾", palette.raised, false);
        selector.setTextColor(palette.text);
        navRow.addView(selector, new LinearLayout.LayoutParams(-1, dp(42)));
        selector.setOnClickListener(view -> showNavigationMenu());
    }

    private void showNavigationMenu() {
        String[] groupNames = {"РАБОТА", "КЛИЕНТЫ И СВЯЗЬ", "ФИНАНСЫ", "САЙТ И КОНТЕНТ", "УПРАВЛЕНИЕ"};
        String[][] groups = {
            {"overview", "projects", "tasks", "search"},
            {"clients"},
            {"finance", "prices"},
            {"portfolio", "reviews", "announcement", "templates"},
            {"sync", "team", "activity"}
        };
        ScrollView scroll = new ScrollView(this);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(20), dp(8), dp(20), dp(12));
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Разделы админки")
            .setView(scroll)
            .setNegativeButton("Закрыть", null)
            .create();
        for (int groupIndex = 0; groupIndex < groups.length; groupIndex++) {
            List<String> visible = new ArrayList<>();
            for (String id : groups[groupIndex]) {
                if ("reviews".equals(id) && !"OWNER".equals(role)) continue;
                if ("team".equals(id) && !"OWNER".equals(role)) continue;
                visible.add(id);
            }
            if (visible.isEmpty()) continue;
            TextView heading = label(groupNames[groupIndex], 11, palette.muted, true);
            LinearLayout.LayoutParams headingParams = matchWrap();
            headingParams.topMargin = dp(groupIndex == 0 ? 2 : 14);
            headingParams.bottomMargin = dp(6);
            content.addView(heading, headingParams);
            for (int i = 0; i < visible.size(); i += 2) {
                LinearLayout row = horizontal();
                for (int column = 0; column < 2; column++) {
                    int itemIndex = i + column;
                    if (itemIndex >= visible.size()) {
                        row.addView(new View(this), new LinearLayout.LayoutParams(0, dp(44), 1f));
                        continue;
                    }
                    String id = visible.get(itemIndex);
                    boolean selected = id.equals(currentSection);
                    Button item = button(sectionTitle(id), selected ? palette.accent : palette.raised, selected);
                    if (!selected) item.setTextColor(palette.text);
                    LinearLayout.LayoutParams itemParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
                    if (column == 1) itemParams.leftMargin = dp(7);
                    itemParams.bottomMargin = dp(7);
                    row.addView(item, itemParams);
                    item.setOnClickListener(view -> {
                        dialog.dismiss();
                        showSection(id);
                    });
                }
                content.addView(row, matchWrap());
            }
        }
        scroll.addView(content, new ScrollView.LayoutParams(-1, -2));
        dialog.show();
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
            case "search":
                showSearchScreen();
                break;
            case "sync":
                showSyncScreen();
                break;
            default:
                showMessagePage("Раздел не найден", "Выберите раздел из меню.");
        }
    }

    private void renderWorkspaceSection(String section, JSONObject data) {
        checkWorkspaceEvents(data);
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
            addSectionLabel(page, "Быстрые действия");
            addOverviewQuickActions(page, clients, projects);
            addSectionLabel(page, "Сначала — задачи, требующие внимания");
            addPriorityTasks(page, projects, 4);
            addSectionLabel(page, "Ближайшие проекты");
            for (int i = 0; i < Math.min(projects.length(), 5); i++) addProjectCard(page, projects.optJSONObject(i));
            if (projects.length() == 0) page.addView(emptyText("Пока нет проектов."), matchWrap());
            addAction(page, "Открыть все проекты", () -> showSection("projects"));
        } else if ("projects".equals(section)) {
            if (canEdit()) {
                addAction(page, "🔗 Создать ссылку статуса и SMS", () -> showCreateOrderTrackingDialog(clients, projects));
                addAction(page, "＋ Новый проект", () -> showCreateProjectDialog(clients));
            }
            for (int i = 0; i < projects.length(); i++) addProjectCard(page, projects.optJSONObject(i));
            if (projects.length() == 0) page.addView(emptyText("Проектов пока нет."), matchWrap());
        } else if ("tasks".equals(section)) {
            if (canEdit()) addAction(page, "＋ Новая задача", () -> showCreateTaskDialog(projects));
            String[] statusLabels = {"Все статусы", "К выполнению", "В работе", "Ждём клиента", "Готово"};
            String[] statusValues = {"ALL", "TODO", "IN_PROGRESS", "WAITING_CLIENT", "DONE"};
            String[] priorityLabels = {"Любой приоритет", "Высокий", "Обычный", "Низкий"};
            String[] priorityValues = {"ALL", "HIGH", "NORMAL", "LOW"};
            String[] dateLabels = {"Любой срок", "Просрочено", "Сегодня", "Позже", "Без срока"};
            String[] dateValues = {"ALL", "OVERDUE", "TODAY", "UPCOMING", "NO_DATE"};
            String[] sortLabels = {"Сначала срок", "Сначала высокий приоритет", "По названию"};
            String[] sortValues = {"DUE", "PRIORITY", "TITLE"};
            LinearLayout filters = horizontal();
            Spinner statusFilter = spinner(statusLabels, statusLabels[indexOf(statusValues, taskStatusFilter)]);
            Spinner priorityFilter = spinner(priorityLabels, priorityLabels[indexOf(priorityValues, taskPriorityFilter)]);
            filters.addView(statusFilter, new LinearLayout.LayoutParams(0, dp(50), 1f));
            LinearLayout.LayoutParams priorityParams = new LinearLayout.LayoutParams(0, dp(50), 1f);
            priorityParams.leftMargin = dp(6);
            filters.addView(priorityFilter, priorityParams);
            page.addView(filters, topMargin(matchWrap(), 4));
            LinearLayout dateAndSort = horizontal();
            Spinner dateFilter = spinner(dateLabels, dateLabels[indexOf(dateValues, taskDateFilter)]);
            Spinner sortFilter = spinner(sortLabels, sortLabels[indexOf(sortValues, taskSortOrder)]);
            dateAndSort.addView(dateFilter, new LinearLayout.LayoutParams(0, dp(50), 1f));
            LinearLayout.LayoutParams sortParams = new LinearLayout.LayoutParams(0, dp(50), 1f);
            sortParams.leftMargin = dp(6);
            dateAndSort.addView(sortFilter, sortParams);
            page.addView(dateAndSort, topMargin(matchWrap(), 7));
            List<JSONObject[]> taskRows = collectTasks(projects, false);
            statusFilter.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
                private boolean initial = true;
                @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                    if (initial) { initial = false; return; }
                    taskStatusFilter = statusValues[position]; renderWorkspaceSection("tasks", data);
                }
                @Override public void onNothingSelected(android.widget.AdapterView<?> parent) { }
            });
            priorityFilter.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
                private boolean initial = true;
                @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                    if (initial) { initial = false; return; }
                    taskPriorityFilter = priorityValues[position]; renderWorkspaceSection("tasks", data);
                }
                @Override public void onNothingSelected(android.widget.AdapterView<?> parent) { }
            });
            dateFilter.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
                private boolean initial = true;
                @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                    if (initial) { initial = false; return; }
                    taskDateFilter = dateValues[position]; renderWorkspaceSection("tasks", data);
                }
                @Override public void onNothingSelected(android.widget.AdapterView<?> parent) { }
            });
            sortFilter.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
                private boolean initial = true;
                @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                    if (initial) { initial = false; return; }
                    taskSortOrder = sortValues[position]; renderWorkspaceSection("tasks", data);
                }
                @Override public void onNothingSelected(android.widget.AdapterView<?> parent) { }
            });
            taskRows.removeIf(row -> (!"ALL".equals(taskStatusFilter) && !taskStatusFilter.equals(row[1].optString("status", "TODO")))
                || (!"ALL".equals(taskPriorityFilter) && !taskPriorityFilter.equals(row[1].optString("priority", "NORMAL")))
                || !matchesTaskDateFilter(row[1], taskDateFilter));
            sortTasks(taskRows, taskSortOrder);
            if (taskRows.isEmpty()) page.addView(emptyText("Нет задач с такими фильтрами."), matchWrap());
            else for (JSONObject[] row : taskRows) addTaskCard(page, row[0], row[1]);
        } else if ("clients".equals(section)) {
            if (data.optBoolean("_offline")) {
                page.addView(label("Открыта защищённая копия с устройства. Изменения сохранятся в очереди и отправятся после восстановления сети.", 13, palette.muted, false), topMargin(matchWrap(), 5));
            }
            if (canEdit()) addAction(page, "＋ Новый клиент", this::showCreateClientDialog);
            JSONArray recentIds = offlineStore == null ? new JSONArray() : offlineStore.recentClientIds();
            Set<String> renderedRecentIds = new HashSet<>();
            if (recentIds.length() > 0) {
                addSectionLabel(page, "Недавно открытые заявки · доступны из локальной копии");
                for (int i = 0; i < recentIds.length(); i++) {
                    String recentId = recentIds.optString(i, "");
                    JSONObject recentClient = findClientById(clients, recentId);
                    if (recentClient != null) {
                        renderedRecentIds.add(recentId);
                        addClientCard(page, recentClient);
                    }
                }
            }
            if (clients.length() > renderedRecentIds.size()) {
                addSectionLabel(page, renderedRecentIds.isEmpty() ? "Заявки и клиенты" : "Все заявки и клиенты");
                for (int i = 0; i < clients.length(); i++) {
                    JSONObject client = clients.optJSONObject(i);
                    if (client != null && !renderedRecentIds.contains(client.optString("id", ""))) addClientCard(page, client);
                }
            }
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

    private void showSearchScreen() {
        if (!unlocked) return;
        LinearLayout page = pageWithHeading("Общий поиск", "Проекты, клиенты и задачи — с серверными фильтрами или последней локальной копией");
        EditText query = field("Имя, телефон, название или текст", false);
        Spinner type = spinner(new String[] {"Всё", "Проекты", "Клиенты", "Задачи"}, "Всё");
        Spinner status = spinner(new String[] {"Любой статус", "В работе", "На доработке", "Завершён", "Новый", "Активный", "На паузе", "Архив", "К выполнению", "В ожидании", "Ждём клиента", "Готово"}, "Любой статус");
        EditText from = field("С даты, ГГГГ-ММ-ДД", false);
        EditText to = field("По дату, ГГГГ-ММ-ДД", false);
        page.addView(query, topMargin(matchWrap(), 6));
        page.addView(type, topMargin(matchWrap(), 8));
        page.addView(status, topMargin(matchWrap(), 8));
        LinearLayout range = horizontal();
        range.addView(from, new LinearLayout.LayoutParams(0, dp(54), 1f));
        LinearLayout.LayoutParams toParams = new LinearLayout.LayoutParams(0, dp(54), 1f); toParams.leftMargin = dp(8);
        range.addView(to, toParams);
        page.addView(range, topMargin(matchWrap(), 8));
        Button searchButton = button("Найти", palette.accent, true);
        page.addView(searchButton, topMargin(matchWrap(), 10));
        searchButton.setOnClickListener(view -> {
            String fromDate = value(from);
            String toDate = value(to);
            if ((!fromDate.isEmpty() && !isIsoDate(fromDate)) || (!toDate.isEmpty() && !isIsoDate(toDate))) {
                toast("Введите даты в формате ГГГГ-ММ-ДД."); return;
            }
            if (!fromDate.isEmpty() && !toDate.isEmpty() && fromDate.compareTo(toDate) > 0) {
                toast("Конечная дата не может быть раньше начальной."); return;
            }
            String[] typeValues = {"ALL", "PROJECT", "CLIENT", "TASK"};
            String[] statusValues = {"", "ACCEPTED", "REVISION", "COMPLETED", "LEAD", "ACTIVE", "PAUSED", "ARCHIVED", "TODO", "IN_PROGRESS", "WAITING_CLIENT", "DONE"};
            String typeValue = typeValues[type.getSelectedItemPosition()];
            String statusValue = statusValues[status.getSelectedItemPosition()];
            String searchPath = "/api/workspace/search?q=" + Uri.encode(value(query)) + "&type=" + typeValue;
            if (!statusValue.isEmpty()) searchPath += "&status=" + statusValue;
            if (!fromDate.isEmpty()) searchPath += "&from=" + Uri.encode(fromDate);
            if (!toDate.isEmpty()) searchPath += "&to=" + Uri.encode(toDate);
            final String requestPath = searchPath;
            showBusy("Ищем в рабочей зоне…");
            if (api != null && !api.hasValidatedInternet()) {
                renderSearchResults(searchCachedWorkspace(value(query), typeValue, statusValue, fromDate, toDate), true);
                return;
            }
            runApi(() -> api.get(requestPath), this::renderSearchResults, exception -> {
                if (api != null && api.isTransportFailure(exception) && api.cachedWorkspace() != null) {
                    renderSearchResults(searchCachedWorkspace(value(query), typeValue, statusValue, fromDate, toDate), true);
                } else showSectionError(exception);
            });
        });
        showStage(scroll(page));
    }

    private JSONArray searchCachedWorkspace(String query, String type, String status, String from, String to) {
        JSONArray results = new JSONArray();
        JSONObject cached = api == null ? null : api.cachedWorkspace();
        if (cached == null) return results;
        String needle = query == null ? "" : query.trim().toLowerCase(Locale.forLanguageTag("ru-RU"));
        JSONArray projects = array(cached, "projects");
        if (!"CLIENT".equals(type)) {
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null) continue;
                String title = project.optString("title", "");
                String client = project.optString("clientName", "");
                String projectStatus = project.optString("status", "");
                String date = project.optString("deadlineAt", "");
                if ("PROJECT".equals(type) || "ALL".equals(type)) {
                    if (matches(needle, title, client) && (status.isEmpty() || status.equals(projectStatus)) && dateMatches(date, from, to)) {
                        JSONObject result = searchResult("PROJECT", project.optString("id"), title, client, projectStatus, date, project.optString("id"));
                        results.put(result);
                    }
                }
                if (!"PROJECT".equals(type) && !"CLIENT".equals(type)) {
                    JSONArray tasks = array(project, "tasks");
                    for (int j = 0; j < tasks.length(); j++) {
                        JSONObject task = tasks.optJSONObject(j);
                        if (task == null) continue;
                        String taskStatus = task.optString("status", "TODO");
                        String taskDate = task.optString("dueAt", "");
                        if (matches(needle, task.optString("title", ""), task.optString("description", ""), title)
                            && (status.isEmpty() || status.equals(taskStatus)) && dateMatches(taskDate, from, to)) {
                            results.put(searchResult("TASK", task.optString("id"), task.optString("title", ""), title, taskStatus, taskDate, project.optString("id")));
                        }
                    }
                }
            }
        }
        if (!"PROJECT".equals(type) && !"TASK".equals(type)) {
            JSONArray clients = array(cached, "clients");
            for (int i = 0; i < clients.length(); i++) {
                JSONObject client = clients.optJSONObject(i);
                if (client == null) continue;
                String clientStatus = client.optString("status", "LEAD");
                String date = client.optString("createdAt", "");
                if (matches(needle, client.optString("name", ""), client.optString("company", ""), client.optString("phone", ""), client.optString("email", ""))
                    && (status.isEmpty() || status.equals(clientStatus)) && dateMatches(date, from, to)) {
                    results.put(searchResult("CLIENT", client.optString("id"), client.optString("name", ""), client.optString("company", "Клиент"), clientStatus, date, client.optString("id")));
                }
            }
        }
        return results;
    }

    private JSONObject searchResult(String type, String id, String title, String subtitle, String status, String date, String targetId) {
        JSONObject item = new JSONObject();
        try {
            item.put("type", type); item.put("id", id); item.put("title", title); item.put("subtitle", subtitle);
            item.put("status", status); item.put("date", date); item.put("href", "/projects/" + targetId);
        } catch (JSONException ignored) { }
        return item;
    }

    private boolean matches(String needle, String... values) {
        if (needle == null || needle.isEmpty()) return true;
        for (String value : values) if (value != null && value.toLowerCase(Locale.forLanguageTag("ru-RU")).contains(needle)) return true;
        return false;
    }

    private boolean dateMatches(String date, String from, String to) {
        String day = date == null || date.length() < 10 ? "" : date.substring(0, 10);
        return (from == null || from.isEmpty() || (!day.isEmpty() && day.compareTo(from) >= 0))
            && (to == null || to.isEmpty() || (!day.isEmpty() && day.compareTo(to) <= 0));
    }

    private boolean isIsoDate(String value) {
        try { LocalDate.parse(value); return true; }
        catch (Exception ignored) { return false; }
    }

    private void renderSearchResults(JSONObject data) {
        renderSearchResults(array(data, "results"), data.optBoolean("_offline"));
    }

    private void renderSearchResults(JSONArray results, boolean local) {
        LinearLayout page = pageWithHeading("Результаты поиска · " + results.length(), local ? "Локальная копия рабочей зоны; обновите поиск при подключении" : "Актуальные результаты сервера");
        if (results.length() == 0) page.addView(emptyText("Совпадений не найдено."), matchWrap());
        for (int i = 0; i < results.length(); i++) {
            JSONObject item = results.optJSONObject(i);
            if (item == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(searchTypeLabel(item.optString("type")) + " · " + item.optString("title", ""), 17, palette.text, true), matchWrap());
            card.addView(label(item.optString("subtitle", ""), 14, palette.muted, false), topMargin(matchWrap(), 4));
            card.addView(label(searchStatusLabel(item.optString("status", "")) + dueSuffix(item.optString("date", "")), 13, palette.text, false), topMargin(matchWrap(), 6));
            card.setClickable(true); card.setFocusable(true);
            card.setOnClickListener(view -> openSearchResult(item));
            page.addView(card, matchWrap());
        }
        addAction(page, "← Изменить запрос", this::showSearchScreen);
        showStage(scroll(page));
    }

    private String searchTypeLabel(String type) {
        switch (type) { case "PROJECT": return "Проект"; case "CLIENT": return "Клиент"; case "TASK": return "Задача"; default: return type; }
    }

    private String searchStatusLabel(String status) {
        switch (status) {
            case "ACCEPTED": return "В работе"; case "REVISION": return "На доработке"; case "COMPLETED": return "Завершён";
            case "LEAD": return "Новый клиент"; case "ACTIVE": return "Активный клиент"; case "PAUSED": return "На паузе"; case "ARCHIVED": return "Архив";
            case "TODO": return "К выполнению"; case "IN_PROGRESS": return "В работе"; case "WAITING_CLIENT": return "Ждём клиента"; case "DONE": return "Готово";
            default: return status;
        }
    }

    private void openSearchResult(JSONObject item) {
        JSONObject cached = api == null ? null : api.cachedWorkspace();
        if (cached == null) { showSectionError(new IllegalStateException("Сначала обновите рабочую зону.")); return; }
        String type = item.optString("type", "");
        if ("CLIENT".equals(type)) {
            JSONArray clients = array(cached, "clients");
            for (int i = 0; i < clients.length(); i++) {
                JSONObject client = clients.optJSONObject(i);
                if (client != null && item.optString("id").equals(client.optString("id"))) {
                    LinearLayout page = pageWithHeading(client.optString("name", "Клиент"), "Карточка из рабочей зоны");
                    addClientCard(page, client);
                    addAction(page, "← К поиску", this::showSearchScreen);
                    showStage(scroll(page)); return;
                }
            }
            return;
        }
        String projectId = item.optString("href", "").replaceFirst("^/projects/", "");
        JSONArray projects = array(cached, "projects");
        for (int i = 0; i < projects.length(); i++) {
            JSONObject project = projects.optJSONObject(i);
            if (project != null && projectId.equals(project.optString("id"))) { showProjectDetails(project); return; }
        }
    }

    private void addOverviewQuickActions(LinearLayout page, JSONArray clients, JSONArray projects) {
        if (canEdit()) {
            addQuickActionRow(page, "⌕ Поиск", () -> showSection("search"), "＋ Задача", () -> showCreateTaskDialog(projects));
            addQuickActionRow(page, "＋ Проект", () -> showCreateProjectDialog(clients), "＋ Клиент", this::showCreateClientDialog);
        } else {
            addQuickActionRow(page, "⌕ Поиск", () -> showSection("search"), "Задачи", () -> showSection("tasks"));
        }
        addQuickActionRow(page, "Синхронизация", this::showSyncScreen,
            api != null && api.queuedMutationCount() > 0 ? "В очереди: " + api.queuedMutationCount() : "Черновики: " + offlineStore.draftCount(),
            this::showSyncScreen);
    }

    private void addQuickActionRow(LinearLayout page, String firstLabel, Runnable first, String secondLabel, Runnable second) {
        LinearLayout row = horizontal();
        Button firstButton = button(firstLabel, palette.raised, false);
        firstButton.setTextColor(palette.text);
        Button secondButton = button(secondLabel, palette.raised, false);
        secondButton.setTextColor(palette.text);
        row.addView(firstButton, new LinearLayout.LayoutParams(0, dp(48), 1f));
        LinearLayout.LayoutParams secondParams = new LinearLayout.LayoutParams(0, dp(48), 1f);
        secondParams.leftMargin = dp(8);
        row.addView(secondButton, secondParams);
        firstButton.setOnClickListener(view -> first.run());
        secondButton.setOnClickListener(view -> second.run());
        page.addView(row, topMargin(matchWrap(), 6));
    }

    private void addPriorityTasks(LinearLayout page, JSONArray projects, int limit) {
        List<JSONObject[]> rows = collectTasks(projects, false);
        sortTasks(rows, "PRIORITY");
        int count = Math.min(limit, rows.size());
        if (count == 0) {
            page.addView(emptyText("Нет открытых задач — отличный темп."), matchWrap());
            return;
        }
        for (int i = 0; i < count; i++) addTaskCard(page, rows.get(i)[0], rows.get(i)[1]);
    }

    private List<JSONObject[]> collectTasks(JSONArray projects, boolean includeCompleted) {
        List<JSONObject[]> rows = new ArrayList<>();
        for (int i = 0; i < projects.length(); i++) {
            JSONObject project = projects.optJSONObject(i);
            if (project == null) continue;
            JSONArray tasks = array(project, "tasks");
            for (int j = 0; j < tasks.length(); j++) {
                JSONObject task = tasks.optJSONObject(j);
                if (task == null || (!includeCompleted && "DONE".equals(task.optString("status")))) continue;
                rows.add(new JSONObject[] {project, task});
            }
        }
        return rows;
    }

    private boolean matchesTaskDateFilter(JSONObject task, String filter) {
        if ("ALL".equals(filter)) return true;
        String due = task == null ? "" : task.optString("dueAt", "").trim();
        if (due.length() < 10) return "NO_DATE".equals(filter);
        if ("NO_DATE".equals(filter)) return false;
        try {
            java.time.LocalDate dueDate = java.time.LocalDate.parse(due.substring(0, 10));
            java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Moscow"));
            switch (filter) {
                case "OVERDUE": return dueDate.isBefore(today);
                case "TODAY": return dueDate.equals(today);
                case "UPCOMING": return dueDate.isAfter(today);
                default: return true;
            }
        } catch (java.time.DateTimeException ignored) {
            return "NO_DATE".equals(filter);
        }
    }

    private void checkWorkspaceEvents(JSONObject workspace) {
        if (workspace == null) return;
        if (notificationWorkspaceBaseline == null) {
            try { notificationWorkspaceBaseline = new JSONObject(workspace.toString()); }
            catch (JSONException ignored) { }
            return;
        }
        Map<String, String> oldTasks = taskDeadlines(notificationWorkspaceBaseline);
        Map<String, String> currentTasks = taskDeadlines(workspace);
        int newTasks = 0;
        int changedDeadlines = 0;
        for (Map.Entry<String, String> entry : currentTasks.entrySet()) {
            if (!oldTasks.containsKey(entry.getKey())) newTasks++;
            else if (!oldTasks.get(entry.getKey()).equals(entry.getValue())) changedDeadlines++;
        }
        Map<String, String> oldApprovals = approvalFingerprints(notificationWorkspaceBaseline);
        Map<String, String> currentApprovals = approvalFingerprints(workspace);
        int changedApprovals = 0;
        for (Map.Entry<String, String> entry : currentApprovals.entrySet()) {
            if (!oldApprovals.containsKey(entry.getKey()) || !oldApprovals.get(entry.getKey()).equals(entry.getValue())) changedApprovals++;
        }
        try { notificationWorkspaceBaseline = new JSONObject(workspace.toString()); }
        catch (JSONException ignored) { }
        AdminNotifications.showWorkspaceEvents(this,
            appSettings.areNewTaskAlertsEnabled() ? newTasks : 0,
            appSettings.areDeadlineChangeAlertsEnabled() ? changedDeadlines : 0,
            appSettings.areApprovalAlertsEnabled() ? changedApprovals : 0);
    }

    private Map<String, String> taskDeadlines(JSONObject workspace) {
        Map<String, String> result = new HashMap<>();
        JSONArray projects = array(workspace, "projects");
        for (int i = 0; i < projects.length(); i++) {
            JSONObject project = projects.optJSONObject(i);
            JSONArray tasks = project == null ? null : project.optJSONArray("tasks");
            if (tasks == null) continue;
            for (int j = 0; j < tasks.length(); j++) {
                JSONObject task = tasks.optJSONObject(j);
                String id = task == null ? "" : task.optString("id", "");
                if (!id.isEmpty()) result.put(id, task.optString("dueAt", ""));
            }
        }
        return result;
    }

    private Map<String, String> approvalFingerprints(JSONObject workspace) {
        Map<String, String> result = new HashMap<>();
        collectApprovalFingerprints(workspace, false, result);
        return result;
    }

    private void collectApprovalFingerprints(Object value, boolean insideApproval, Map<String, String> result) {
        if (value instanceof JSONObject) {
            JSONObject object = (JSONObject) value;
            String id = object.optString("id", "");
            if (insideApproval && !id.isEmpty()) result.put(id, object.toString());
            java.util.Iterator<String> keys = object.keys();
            while (keys.hasNext()) {
                String key = keys.next();
                collectApprovalFingerprints(object.opt(key), insideApproval || key.toLowerCase(Locale.ROOT).contains("approval"), result);
            }
        } else if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            for (int i = 0; i < array.length(); i++) collectApprovalFingerprints(array.opt(i), insideApproval, result);
        }
    }

    private void sortTasks(List<JSONObject[]> rows, String order) {
        Collections.sort(rows, (left, right) -> {
            JSONObject first = left[1];
            JSONObject second = right[1];
            if ("TITLE".equals(order)) return first.optString("title", "").compareToIgnoreCase(second.optString("title", ""));
            if ("PRIORITY".equals(order)) {
                int priority = Integer.compare(priorityRank(second.optString("priority", "NORMAL")), priorityRank(first.optString("priority", "NORMAL")));
                if (priority != 0) return priority;
            }
            int due = dueSortKey(first.optString("dueAt", "")).compareTo(dueSortKey(second.optString("dueAt", "")));
            if (due != 0) return due;
            return Integer.compare(priorityRank(second.optString("priority", "NORMAL")), priorityRank(first.optString("priority", "NORMAL")));
        });
    }

    private int priorityRank(String priority) {
        switch (priority) { case "HIGH": return 3; case "LOW": return 1; default: return 2; }
    }

    private String dueSortKey(String value) {
        return value == null || value.trim().isEmpty() || "null".equals(value) ? "9999-12-31" : value;
    }

    private int indexOf(String[] values, String target) {
        for (int i = 0; i < values.length; i++) if (values[i].equals(target)) return i;
        return 0;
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

    private JSONObject findClientById(JSONArray clients, String clientId) {
        if (clients == null || clientId == null || clientId.isEmpty()) return null;
        for (int i = 0; i < clients.length(); i++) {
            JSONObject client = clients.optJSONObject(i);
            if (client != null && clientId.equals(client.optString("id", ""))) return client;
        }
        return null;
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
        LinearLayout contact = horizontal();
        String phone = client.optString("phone", "").trim();
        String email = client.optString("email", "").trim();
        if (!phone.isEmpty()) {
            Button call = button("Позвонить", palette.raised, false); call.setTextColor(palette.text);
            contact.addView(call, new LinearLayout.LayoutParams(0, dp(42), 1f));
            call.setOnClickListener(view -> openContactIntent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone, null)));
        }
        if (!email.isEmpty()) {
            Button mail = button("Написать", palette.raised, false); mail.setTextColor(palette.text);
            LinearLayout.LayoutParams mailParams = new LinearLayout.LayoutParams(0, dp(42), 1f);
            if (contact.getChildCount() > 0) mailParams.leftMargin = dp(8);
            contact.addView(mail, mailParams);
            mail.setOnClickListener(view -> openContactIntent(Intent.ACTION_SENDTO, Uri.parse("mailto:" + Uri.encode(email))));
        }
        if (contact.getChildCount() > 0) card.addView(contact, topMargin(matchWrap(), 9));
        Button open = button("Открыть заявку · доступно из локальной копии", palette.raised, false);
        open.setTextColor(palette.text);
        open.setOnClickListener(view -> showClientDetails(client));
        card.addView(open, topMargin(matchWrap(), 9));
        LinearLayout actions = horizontal();
        if (canEdit()) {
            Button edit = button("Изменить", palette.raised, false);
            edit.setTextColor(palette.text);
            LinearLayout.LayoutParams editParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
            editParams.leftMargin = dp(6);
            actions.addView(edit, editParams);
            edit.setOnClickListener(view -> showEditClientDialog(client));
        }
        Button interaction = button("＋ Записать контакт", palette.accent, true);
        LinearLayout.LayoutParams interactionParams = new LinearLayout.LayoutParams(0, dp(44), 1f);
        interactionParams.leftMargin = dp(6);
        actions.addView(interaction, interactionParams);
        interaction.setOnClickListener(view -> showInteractionDialog(client));
        card.addView(actions, topMargin(matchWrap(), 10));
        page.addView(card, matchWrap());
    }

    private void showClientDetails(JSONObject client) {
        String clientId = client.optString("id", "");
        if (offlineStore != null) {
            try { offlineStore.markClientOpened(clientId); }
            catch (RuntimeException exception) { toast(errorMessage(exception)); }
        }
        List<String> details = new ArrayList<>();
        addClientDetail(details, "Телефон", client.optString("phone", ""));
        addClientDetail(details, "Компания", client.optString("company", ""));
        addClientDetail(details, "Статус", clientStatusLabel(client.optString("status", "LEAD")));
        addClientDetail(details, "Последняя услуга", client.optString("lastRequestedService", ""));
        addClientDetail(details, "Следующий шаг", client.optString("nextContactAction", ""));
        addClientDetail(details, "Заметки", client.optString("notes", ""));
        StringBuilder messageBuilder = new StringBuilder();
        for (String detail : details) {
            if (messageBuilder.length() > 0) messageBuilder.append("\n\n");
            messageBuilder.append(detail);
        }
        String message = messageBuilder.toString();
        if (message.isEmpty()) message = "В карточке пока нет дополнительных сведений.";
        new AlertDialog.Builder(this).setTitle(client.optString("name", "Заявка"))
            .setMessage(message)
            .setPositiveButton("Записать контакт", (dialog, which) -> showInteractionDialog(client))
            .setNegativeButton("Закрыть", null)
            .show();
    }

    private void addClientDetail(List<String> details, String label, String value) {
        if (value == null || value.trim().isEmpty() || "null".equals(value)) return;
        details.add(label + ": " + value.trim());
    }

    private void openContactIntent(String action, Uri uri) {
        Intent intent = new Intent(action, uri);
        if (intent.resolveActivity(getPackageManager()) == null) {
            toast("На устройстве нет приложения для этого действия.");
            return;
        }
        try { startActivity(intent); }
        catch (Exception exception) { toast("Не удалось открыть приложение связи."); }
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

    private void showCreateOrderTrackingDialog(JSONArray clients, JSONArray projects) {
        if (clients == null || clients.length() == 0) {
            toast("Сначала добавьте клиента.");
            return;
        }
        if (projects == null || projects.length() == 0) {
            toast("Сначала создайте проект для клиента.");
            return;
        }

        List<JSONObject> clientRows = new ArrayList<>();
        List<String> clientLabels = new ArrayList<>();
        for (int i = 0; i < clients.length(); i++) {
            JSONObject client = clients.optJSONObject(i);
            if (client == null || client.optString("id", "").isEmpty()) continue;
            clientRows.add(client);
            String phone = client.optString("phone", "").trim();
            clientLabels.add(client.optString("name", "Клиент") + (phone.isEmpty() ? "" : " · " + phone));
        }
        if (clientRows.isEmpty()) {
            toast("В списке нет клиентов для выбора.");
            return;
        }

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        Spinner clientSpinner = new Spinner(this);
        clientSpinner.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, clientLabels));
        Spinner projectSpinner = new Spinner(this);
        List<JSONObject> projectRows = new ArrayList<>();
        ArrayAdapter<String> projectAdapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new ArrayList<>());
        projectSpinner.setAdapter(projectAdapter);
        Spinner expirySpinner = spinner(new String[] {"1 день", "3 дня", "7 дней", "14 дней", "30 дней"}, "7 дней");
        form.addView(label("Клиент", 13, palette.muted, false), matchWrap());
        form.addView(clientSpinner, topMargin(matchWrap(), 3));
        form.addView(label("Проект клиента", 13, palette.muted, false), topMargin(matchWrap(), 9));
        form.addView(projectSpinner, topMargin(matchWrap(), 3));
        form.addView(label("Срок действия ссылки", 13, palette.muted, false), topMargin(matchWrap(), 9));
        form.addView(expirySpinner, topMargin(matchWrap(), 3));

        Runnable updateProjects = () -> {
            projectRows.clear();
            projectAdapter.clear();
            int selectedClient = clientSpinner.getSelectedItemPosition();
            if (selectedClient < 0 || selectedClient >= clientRows.size()) return;
            String clientId = clientRows.get(selectedClient).optString("id", "");
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project == null || !clientId.equals(project.optString("clientId", ""))) continue;
                projectRows.add(project);
                projectAdapter.add(project.optString("title", "Проект"));
            }
            projectAdapter.notifyDataSetChanged();
        };
        clientSpinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> parent, View view, int position, long id) { updateProjects.run(); }
            @Override public void onNothingSelected(AdapterView<?> parent) { projectRows.clear(); projectAdapter.clear(); }
        });
        updateProjects.run();
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Ссылка для отслеживания заказа").setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton("Создать ссылку", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            int selectedProject = projectSpinner.getSelectedItemPosition();
            int selectedClient = clientSpinner.getSelectedItemPosition();
            if (selectedClient < 0 || selectedClient >= clientRows.size()) {
                toast("Выберите клиента.");
                return;
            }
            if (selectedProject < 0 || selectedProject >= projectRows.size()) {
                toast("Для выбранного клиента нет проекта.");
                return;
            }
            if (api == null || !api.hasValidatedInternet()) {
                toast("Для создания ссылки нужно подключение к интернету. Заявка не сохранена в офлайн-очереди.");
                return;
            }
            JSONObject project = projectRows.get(selectedProject);
            JSONObject client = clientRows.get(selectedClient);
            String projectId = project.optString("id", "");
            if (projectId.isEmpty()) {
                toast("Не удалось определить проект.");
                return;
            }
            int[] expiryDays = {1, 3, 7, 14, 30};
            int expiryPosition = Math.max(0, Math.min(expirySpinner.getSelectedItemPosition(), expiryDays.length - 1));
            JSONObject body = new JSONObject();
            try { body.put("expiresInDays", expiryDays[expiryPosition]); }
            catch (JSONException exception) { toast("Не удалось подготовить запрос."); return; }
            String phone = client.optString("phone", "").trim();
            dialog.dismiss();
            runApi(() -> api.postImmediate("/api/workspace/projects/" + projectId + "/order-tracking", body),
                result -> showOrderTrackingResult(phone, result), exception -> {
                    if (api != null && api.isTransportFailure(exception)) {
                        showMessagePage("Ответ не получен", "Ссылка могла быть создана, но подтверждение не дошло. Повторная отправка не выполняется автоматически; новая попытка создаст отдельную ссылку.");
                    } else {
                        showSectionError(exception);
                    }
                });
        }));
        dialog.show();
    }

    private void showOrderTrackingResult(String phone, JSONObject response) {
        String token = response == null ? "" : response.optString("token", "");
        String expiresAt = response == null ? "" : response.optString("expiresAt", "");
        if (token.isEmpty()) {
            toast("Сервер не вернул ссылку. Проверьте список ссылок на сайте перед повтором.");
            return;
        }
        final String link;
        try { link = api.siteUrlForPath("/track") + "#" + token; }
        catch (Exception exception) { toast("Не удалось подготовить ссылку сайта."); return; }
        String expiry = dateTimeText(expiresAt);
        String message = "Здравствуйте! Ссылка для отслеживания статуса заказа: " + link
            + (expiry.equals("—") ? "" : "\nДействует до " + expiry + ".");
        AlertDialog.Builder result = new AlertDialog.Builder(this)
            .setTitle("Ссылка создана")
            .setMessage("Ссылка действует до " + expiry + ".\n\n" + link)
            .setNegativeButton("Закрыть", null)
            .setNeutralButton("Скопировать ссылку", (dialog, which) -> copyOrderTrackingLink(link));
        if (phone.isEmpty()) {
            result.setPositiveButton("Копировать", (dialog, which) -> copyOrderTrackingLink(link));
        } else {
            result.setPositiveButton("Подготовить SMS", (dialog, which) -> openOrderTrackingSms(phone, message));
        }
        result.show();
    }

    private void copyOrderTrackingLink(String link) {
        ClipboardManager clipboard = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        if (clipboard == null) {
            toast("Не удалось открыть буфер обмена.");
            return;
        }
        clipboard.setPrimaryClip(ClipData.newPlainText("Ссылка статуса заказа", link));
        toast("Ссылка скопирована.");
    }

    private void openOrderTrackingSms(String phone, String message) {
        Uri uri = Uri.parse("smsto:" + Uri.encode(phone)).buildUpon()
            .appendQueryParameter("body", message).build();
        Intent intent = new Intent(Intent.ACTION_SENDTO, uri);
        intent.putExtra("sms_body", message);
        if (intent.resolveActivity(getPackageManager()) == null) {
            toast("На устройстве нет приложения для SMS. Скопируйте ссылку и отправьте её вручную.");
            return;
        }
        try { startActivity(intent); }
        catch (Exception exception) { toast("Не удалось открыть SMS-композер. Скопируйте ссылку и отправьте её вручную."); }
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
        String draftKey = draftKey("new-task", currentSection);
        bindDraft(form, draftKey, Arrays.asList(title, description, due), Arrays.asList(projectSpinner, status, priority));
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
            submitDraft(draftKey, () -> runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/tasks", body),
                "Задача создана.", () -> showSection(currentSection)));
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
        String draftKey = draftKey("task", task == null ? project.optString("id") + ":new" : task.optString("id"));
        bindDraft(form, draftKey, Arrays.asList(title, description, due), Arrays.asList(status, priority));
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
                    submitDraft(draftKey, () -> runMutation(() -> api.post("/api/workspace/projects/" + projectId + "/tasks", body), "Задача создана.", () -> showSection(currentSection)));
                } else {
                    submitDraft(draftKey, () -> runMutation(() -> api.patch("/api/workspace/projects/" + projectId + "/tasks/" + task.optString("id"), body), "Задача обновлена.", () -> showSection(currentSection)));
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
        addProjectCommunications(page, project);
        JSONArray payments = array(project, "payments");
        addSectionLabel(page, "Оплаты · " + money(sum(payments, "amountKopecks").toString()));
        for (int i = 0; i < payments.length(); i++) {
            JSONObject item = payments.optJSONObject(i);
            if (item == null) continue;
            LinearLayout paymentCard = cardBox();
            paymentCard.addView(label(money(item.optString("amountKopecks", "0")) + " · " + paymentKind(item.optString("kind", "")), 15, palette.text, true), matchWrap());
            paymentCard.addView(label(dateText(item.optString("paidAt", "")) + noteSuffix(item.optString("note", "")), 13, palette.muted, false), topMargin(matchWrap(), 4));
            if (canFinance()) addCardAction(paymentCard, "Прикрепить квитанцию (PDF)", () -> chooseAttachment(id, "PAYMENT", item.optString("id", "")));
            page.addView(paymentCard, matchWrap());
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
        for (int i = 0; i < tasks.length(); i++) {
            JSONObject task = tasks.optJSONObject(i);
            addTaskCard(page, project, task);
            if (canEdit() && task != null) addAction(page, "Прикрепить файл к задаче · " + task.optString("title", "Задача"),
                () -> chooseAttachment(id, "TASK", task.optString("id", "")));
        }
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
            if (canEdit()) addAction(page, "Прикрепить файл к пункту · " + check.optString("title", "Чек-лист"),
                () -> chooseAttachment(id, "CHECK", check.optString("id", "")));
        }
        if (canEdit()) addAction(page, "＋ Добавить пункт чек-листа", () -> showAddCheckDialog(project));
        addWorkflowSections(page, project);
        addProjectFiles(page, project);
        addAction(page, "← Назад к проектам", () -> showSection("projects"));
        showStage(scroll(page));
    }

    private JSONObject clientForProject(JSONObject project) {
        String clientId = project.optString("clientId", "");
        JSONObject cached = api == null ? null : api.cachedWorkspace();
        JSONArray clients = array(cached, "clients");
        for (int i = 0; i < clients.length(); i++) {
            JSONObject client = clients.optJSONObject(i);
            if (client != null && clientId.equals(client.optString("id", ""))) return client;
        }
        return null;
    }

    private void addProjectCommunications(LinearLayout page, JSONObject project) {
        String projectId = project.optString("id", "");
        JSONArray contacts = array(project, "contacts");
        JSONObject client = clientForProject(project);
        addSectionLabel(page, "Контакты для связи · " + contacts.length());
        if (client != null && !client.optString("phone", "").trim().isEmpty()) {
            LinearLayout card = cardBox();
            card.addView(label("Клиент · " + client.optString("name", project.optString("clientName", "")), 15, palette.text, true), matchWrap());
            card.addView(label(client.optString("phone", ""), 14, palette.muted, false), topMargin(matchWrap(), 4));
            addCardAction(card, "Позвонить", () -> openContactIntent(Intent.ACTION_DIAL, Uri.fromParts("tel", client.optString("phone", ""), null)));
            addCardAction(card, "Написать SMS", () -> openContactIntent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", client.optString("phone", ""), null)));
            page.addView(card, matchWrap());
        }
        for (int i = 0; i < contacts.length(); i++) {
            JSONObject contact = contacts.optJSONObject(i);
            if (contact == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(contact.optString("name", "Контакт"), 15, palette.text, true), matchWrap());
            card.addView(label(contact.optString("phone", ""), 14, palette.muted, false), topMargin(matchWrap(), 4));
            if (!contact.optString("question", "").trim().isEmpty()) {
                card.addView(label("Уточнить: " + contact.optString("question"), 13, palette.muted, false), topMargin(matchWrap(), 4));
            }
            addCardAction(card, "Позвонить", () -> openContactIntent(Intent.ACTION_DIAL, Uri.fromParts("tel", contact.optString("phone", ""), null)));
            addCardAction(card, "Написать SMS", () -> openContactIntent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", contact.optString("phone", ""), null)));
            if (canEdit()) {
                addCardAction(card, "Изменить контакт", () -> showProjectContactEditor(project, contact));
                addCardAction(card, "Удалить контакт", () -> confirmDeleteProjectContact(project, contact));
            }
            page.addView(card, matchWrap());
        }
        if (contacts.length() == 0 && (client == null || client.optString("phone", "").trim().isEmpty())) {
            page.addView(emptyText("Добавьте телефон клиента или дополнительный контакт проекта."), matchWrap());
        }
        if (canEdit()) addAction(page, "＋ Добавить контакт для связи", () -> showProjectContactEditor(project, null));

        addSectionLabel(page, "План общения");
        if (canEdit()) addAction(page, "＋ Запланировать звонок или сообщение", () -> showProjectInteractionEditor(project));
        LinearLayout interactionPanel = new LinearLayout(this);
        interactionPanel.setOrientation(LinearLayout.VERTICAL);
        page.addView(interactionPanel, matchWrap());
        loadProjectInteractions(project, interactionPanel);
    }

    private void showProjectContactEditor(JSONObject project, JSONObject contact) {
        boolean editing = contact != null;
        EditText name = field("Имя и фамилия", false);
        EditText phone = field("Телефон", false);
        EditText question = field("Что нужно уточнить?", true);
        if (editing) {
            name.setText(contact.optString("name", ""));
            phone.setText(contact.optString("phone", ""));
            question.setText(contact.optString("question", ""));
        }
        String key = draftKey("project-contact", editing ? contact.optString("id") : project.optString("id"));
        showForm(editing ? "Изменить контакт проекта" : "Новый контакт проекта", key,
            Arrays.asList(name, phone, question), Collections.emptyList(), () -> {
                if (value(name).isEmpty() || value(phone).replaceAll("\\D", "").length() < 4) {
                    toast("Укажите имя и рабочий телефон.");
                    return;
                }
                JSONObject body = new JSONObject();
                try {
                    body.put("name", value(name));
                    body.put("phone", value(phone));
                    body.put("question", value(question));
                } catch (JSONException ignored) { }
                String path = "/api/workspace/projects/" + project.optString("id") + "/contacts";
                runMutation(() -> editing
                    ? api.patch(path + "/" + contact.optString("id"), body)
                    : api.postImmediate(path, body),
                    editing ? "Контакт обновлён." : "Контакт добавлен.", () -> refreshProjectDetails(project.optString("id")));
            });
    }

    private void confirmDeleteProjectContact(JSONObject project, JSONObject contact) {
        new AlertDialog.Builder(this)
            .setTitle("Удалить контакт?")
            .setMessage(contact.optString("name", "Контакт") + " будет удалён только из этого проекта.")
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Удалить", (dialog, which) -> runMutation(
                () -> api.delete("/api/workspace/projects/" + project.optString("id") + "/contacts/" + contact.optString("id")),
                "Контакт удалён.", () -> refreshProjectDetails(project.optString("id"))))
            .show();
    }

    private void showProjectInteractionEditor(JSONObject project) {
        JSONObject client = clientForProject(project);
        JSONArray contacts = array(project, "contacts");
        List<String> contactIds = new ArrayList<>();
        List<String> contactLabels = new ArrayList<>();
        if (client != null && !client.optString("phone", "").trim().isEmpty()) {
            contactIds.add("");
            contactLabels.add(client.optString("name", project.optString("clientName", "Клиент")) + " · " + client.optString("phone", ""));
        }
        for (int i = 0; i < contacts.length(); i++) {
            JSONObject contact = contacts.optJSONObject(i);
            if (contact == null || contact.optString("phone", "").trim().isEmpty()) continue;
            contactIds.add(contact.optString("id", ""));
            contactLabels.add(contact.optString("name", "Контакт") + " · " + contact.optString("phone", ""));
        }
        if (contactIds.isEmpty()) {
            toast("Сначала укажите телефон клиента или добавьте контакт для связи.");
            return;
        }
        Spinner recipient = spinner(contactLabels.toArray(new String[0]), contactLabels.get(0));
        Spinner action = spinner(new String[] {"CALL", "MESSAGE"}, "CALL");
        EditText scheduledAt = field("Когда · ГГГГ-ММ-ДД ЧЧ:ММ", false);
        DateTimeFormatter inputFormat = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
        scheduledAt.setText(LocalDateTime.now(ZoneId.of("Europe/Moscow")).plusHours(1).format(inputFormat));
        Button pickTime = button("Выбрать дату и время", palette.raised, false);
        pickTime.setTextColor(palette.text);
        pickTime.setOnClickListener(view -> pickContactDateTime(scheduledAt));
        EditText topic = field("О чём поговорить?", true);
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(recipient, matchWrap());
        form.addView(action, topMargin(matchWrap(), 8));
        form.addView(scheduledAt, topMargin(matchWrap(), 8));
        form.addView(pickTime, topMargin(matchWrap(), 6));
        form.addView(topic, topMargin(matchWrap(), 8));
        String key = draftKey("contact-plan", project.optString("id"));
        bindDraft(form, key, Arrays.asList(scheduledAt, topic), Arrays.asList(recipient, action));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Запланировать контакт").setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton("Добавить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String isoDate = parseContactScheduledAt(value(scheduledAt));
            if (isoDate == null) { scheduledAt.setError("Выберите дату и время"); return; }
            if (value(topic).isEmpty()) { topic.setError("Напишите тему контакта"); return; }
            JSONObject body = new JSONObject();
            try {
                String contactId = contactIds.get(Math.max(0, Math.min(recipient.getSelectedItemPosition(), contactIds.size() - 1)));
                body.put("contactId", contactId.isEmpty() ? JSONObject.NULL : contactId);
                body.put("action", "MESSAGE".equals(action.getSelectedItem().toString()) ? "MESSAGE" : "CALL");
                body.put("scheduledAt", isoDate);
                body.put("topic", value(topic));
            } catch (JSONException ignoredBody) { }
            dialog.dismiss();
            submitDraft(key, () -> runMutation(
                () -> api.postImmediate("/api/workspace/projects/" + project.optString("id") + "/contact-interactions", body),
                "Контакт добавлен в план.", () -> refreshProjectDetails(project.optString("id"))));
        }));
        dialog.show();
    }

    private void pickContactDateTime(EditText field) {
        DateTimeFormatter format = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
        LocalDateTime current;
        try { current = LocalDateTime.parse(value(field), format); }
        catch (Exception ignored) { current = LocalDateTime.now(ZoneId.of("Europe/Moscow")).plusHours(1); }
        LocalDateTime initial = current;
        new DatePickerDialog(this, (picker, year, month, day) ->
            new TimePickerDialog(this, (timePicker, hour, minute) ->
                field.setText(LocalDateTime.of(year, month + 1, day, hour, minute).format(format)),
                initial.getHour(), initial.getMinute(), true).show(),
            initial.getYear(), initial.getMonthValue() - 1, initial.getDayOfMonth()).show();
    }

    private String parseContactScheduledAt(String value) {
        try {
            return LocalDateTime.parse(value.trim(), DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"))
                .atZone(ZoneId.of("Europe/Moscow")).toInstant().toString();
        } catch (Exception ignored) { return null; }
    }

    private void loadProjectInteractions(JSONObject project, LinearLayout panel) {
        panel.removeAllViews();
        panel.addView(label("Загружаем план общения…", 14, palette.muted, false), matchWrap());
        String path = "/api/workspace/projects/" + project.optString("id") + "/contact-interactions";
        network.execute(() -> {
            try {
                JSONObject response = api.get(path);
                JSONArray items = array(response, "interactions");
                mainHandler.post(() -> renderProjectInteractions(project, panel, items));
            } catch (Exception exception) {
                mainHandler.post(() -> {
                    panel.removeAllViews();
                    panel.addView(label("Не удалось загрузить план общения: " + errorMessage(exception), 13, palette.muted, false), matchWrap());
                    addCardAction(panel, "Повторить", () -> loadProjectInteractions(project, panel));
                });
            }
        });
    }

    private void renderProjectInteractions(JSONObject project, LinearLayout panel, JSONArray items) {
        panel.removeAllViews();
        List<JSONObject> planned = new ArrayList<>();
        List<JSONObject> history = new ArrayList<>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            if ("PLANNED".equals(item.optString("status"))) planned.add(item);
            else history.add(item);
        }
        Collections.sort(planned, (first, second) -> first.optString("scheduledAt", "").compareTo(second.optString("scheduledAt", "")));
        Collections.sort(history, (first, second) -> second.optString("completedAt", second.optString("scheduledAt", "")).compareTo(first.optString("completedAt", first.optString("scheduledAt", ""))));
        addInfoCard(panel, "Запланировано · " + planned.size(), planned.isEmpty() ? "Пока нет звонков или сообщений." : "Ближайшие контакты по этому проекту.");
        for (JSONObject item : planned) addProjectInteractionCard(panel, project, item, true);
        if (!history.isEmpty()) {
            addSectionLabel(panel, "История общения · " + history.size());
            for (JSONObject item : history) addProjectInteractionCard(panel, project, item, false);
        }
    }

    private void addProjectInteractionCard(LinearLayout panel, JSONObject project, JSONObject item, boolean isPlanned) {
        LinearLayout card = cardBox();
        String action = "MESSAGE".equals(item.optString("action")) ? "Сообщение" : "Звонок";
        card.addView(label(action + " · " + contactDateTimeText(item.optString("scheduledAt", "")), 14, palette.text, true), matchWrap());
        card.addView(label(item.optString("contactName", "Контакт") + " · " + item.optString("phone", ""), 13, palette.muted, false), topMargin(matchWrap(), 4));
        card.addView(label(item.optString("topic", ""), 14, palette.text, false), topMargin(matchWrap(), 6));
        if (isPlanned) {
            Button connect = button("Сообщение".equals(action) ? "Написать" : "Позвонить", palette.raised, false);
            connect.setTextColor(palette.text);
            card.addView(connect, topMargin(matchWrap(), 7));
            connect.setOnClickListener(view -> openContactIntent(
                "MESSAGE".equals(item.optString("action")) ? Intent.ACTION_SENDTO : Intent.ACTION_DIAL,
                Uri.fromParts("MESSAGE".equals(item.optString("action")) ? "smsto" : "tel", item.optString("phone", ""), null)));
            if (canEdit()) {
                addCardAction(card, "Записать итог общения", () -> showProjectInteractionOutcome(project, item));
                addCardAction(card, "Отменить план", () -> cancelProjectInteraction(project, item));
            }
        } else {
            card.addView(label("Итог: " + item.optString("outcome", ""), 13, palette.muted, false), topMargin(matchWrap(), 5));
            if (!item.optString("agreement", "").trim().isEmpty()) {
                card.addView(label("Договорённость: " + item.optString("agreement"), 13, palette.muted, false), topMargin(matchWrap(), 4));
            }
        }
        panel.addView(card, matchWrap());
    }

    private String contactDateTimeText(String value) {
        try {
            return DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm").withZone(ZoneId.of("Europe/Moscow"))
                .format(Instant.parse(value));
        } catch (Exception ignored) { return value; }
    }

    private void showProjectInteractionOutcome(JSONObject project, JSONObject item) {
        EditText outcome = field("Как прошло общение?", true);
        EditText agreement = field("О чём договорились?", true);
        showForm("Итог общения", draftKey("contact-outcome", item.optString("id")), Arrays.asList(outcome, agreement), Collections.emptyList(), () -> {
            if (value(outcome).isEmpty()) { outcome.setError("Коротко запишите результат"); return; }
            JSONObject body = new JSONObject();
            try { body.put("status", "COMPLETED"); body.put("outcome", value(outcome)); body.put("agreement", value(agreement)); }
            catch (JSONException ignored) { }
            runMutation(() -> api.patch("/api/workspace/projects/" + project.optString("id") + "/contact-interactions/" + item.optString("id"), body),
                "Итог общения сохранён.", () -> refreshProjectDetails(project.optString("id")));
        });
    }

    private void cancelProjectInteraction(JSONObject project, JSONObject item) {
        new AlertDialog.Builder(this).setTitle("Отменить контакт?")
            .setMessage("Запланированный звонок или сообщение будет помечен как отменённый.")
            .setNegativeButton("Не отменять", null)
            .setPositiveButton("Отменить план", (dialog, which) -> {
                JSONObject body = new JSONObject();
                try { body.put("status", "CANCELLED"); } catch (JSONException ignored) { }
                runMutation(() -> api.patch("/api/workspace/projects/" + project.optString("id") + "/contact-interactions/" + item.optString("id"), body),
                    "Контакт отменён.", () -> refreshProjectDetails(project.optString("id")));
            }).show();
    }

    private void addWorkflowSections(LinearLayout page, JSONObject project) {
        String projectId = project.optString("id", "");
        JSONArray stages = array(project, "stages");
        addSectionLabel(page, "Этапы проекта · " + stages.length());
        String[] stageValues = {"TODO", "IN_PROGRESS", "DONE"};
        String[] stageLabels = {"К выполнению", "В работе", "Готово"};
        for (int i = 0; i < stages.length(); i++) {
            JSONObject stageItem = stages.optJSONObject(i);
            if (stageItem == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(stageItem.optString("title", "Этап"), 15, palette.text, true), matchWrap());
            Spinner state = spinner(stageLabels, stageLabels[indexOf(stageValues, stageItem.optString("status", "TODO"))]);
            state.setEnabled(canEdit());
            card.addView(state, topMargin(matchWrap(), 6));
            final boolean[] firstSelection = {true};
            state.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
                @Override public void onItemSelected(AdapterView<?> parent, View view, int position, long rowId) {
                    if (firstSelection[0]) { firstSelection[0] = false; return; }
                    String nextStatus = stageValues[Math.max(0, Math.min(position, stageValues.length - 1))];
                    if (nextStatus.equals(stageItem.optString("status", "TODO"))) return;
                    JSONObject body = new JSONObject();
                    try { body.put("status", nextStatus); } catch (JSONException ignored) { }
                    runMutation(() -> api.patch("/api/workspace/projects/" + projectId + "/stages/" + stageItem.optString("id"), body),
                        "Этап обновлён.", () -> refreshProjectDetails(projectId));
                }
                @Override public void onNothingSelected(AdapterView<?> parent) { }
            });
            page.addView(card, matchWrap());
        }
        if (canEdit()) addAction(page, "＋ Файл к этапам / проекту", () -> chooseAttachment(projectId, "PROJECT", ""));

        JSONArray approvals = array(project, "approvals");
        addSectionLabel(page, "Согласования · " + approvals.length());
        if (canEdit()) addAction(page, "＋ Новое согласование", () -> showApprovalEditor(project, null));
        for (int i = 0; i < approvals.length(); i++) {
            JSONObject approval = approvals.optJSONObject(i);
            if (approval == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(approval.optString("title", "Согласование"), 16, palette.text, true), matchWrap());
            card.addView(label(approvalStatusLabel(approval.optString("status", "DRAFT")), 13, palette.muted, false), topMargin(matchWrap(), 4));
            if (!approval.optString("details", "").isEmpty()) card.addView(label(approval.optString("details"), 14, palette.text, false), topMargin(matchWrap(), 5));
            if (!approval.optString("clientComment", "").isEmpty()) card.addView(label("Комментарий: " + approval.optString("clientComment"), 13, palette.muted, false), topMargin(matchWrap(), 4));
            if (canEdit()) {
                addCardAction(card, "Изменить статус / карточку", () -> showApprovalEditor(project, approval));
                addCardAction(card, "Прикрепить файл", () -> chooseAttachment(projectId, "APPROVAL", approval.optString("id", "")));
            }
            page.addView(card, matchWrap());
        }

        JSONArray materials = array(project, "materials");
        addSectionLabel(page, "Материалы от клиента · " + materials.length());
        if (canEdit()) addAction(page, "＋ Запросить материал", () -> showMaterialEditor(project, null));
        for (int i = 0; i < materials.length(); i++) {
            JSONObject material = materials.optJSONObject(i);
            if (material == null) continue;
            LinearLayout card = cardBox();
            card.addView(label(material.optString("title", "Материал"), 16, palette.text, true), matchWrap());
            card.addView(label("RECEIVED".equals(material.optString("status")) ? "Получен" : "Ожидается" + dueSuffix(material.optString("dueAt", "")), 13, palette.muted, false), topMargin(matchWrap(), 4));
            if (!material.optString("details", "").isEmpty()) card.addView(label(material.optString("details"), 14, palette.text, false), topMargin(matchWrap(), 5));
            if (canEdit()) {
                addCardAction(card, "Изменить / отметить получение", () -> showMaterialEditor(project, material));
                addCardAction(card, "Прикрепить файл", () -> chooseAttachment(projectId, "MATERIAL", material.optString("id", "")));
            }
            page.addView(card, matchWrap());
        }
    }

    private void addProjectFiles(LinearLayout page, JSONObject project) {
        String projectId = project.optString("id", "");
        JSONArray files = array(project, "files");
        addSectionLabel(page, "Файлы · " + files.length());
        if (canEdit()) addAction(page, "＋ Фото или документ", () -> chooseAttachment(projectId, "PROJECT", ""));
        for (int i = 0; i < files.length(); i++) {
            JSONObject file = files.optJSONObject(i);
            if (file == null) continue;
            String context = file.optString("contextTitle", "Проект");
            String caption = file.optString("caption", "");
            String description = context + " · " + file.optString("contextType", "PROJECT")
                + (caption.isEmpty() ? "" : "\n" + caption) + " · " + humanFileSize(file.optString("sizeBytes", "0"));
            LinearLayout card = cardBox();
            card.addView(label(file.optString("fileName", "Файл"), 15, palette.text, true), matchWrap());
            card.addView(label(description, 13, palette.muted, false), topMargin(matchWrap(), 4));
            addCardAction(card, "Скачать / открыть", () -> openProjectFile(projectId, file));
            page.addView(card, matchWrap());
        }
        if (files.length() == 0) page.addView(emptyText("В проекте пока нет прикреплённых файлов."), matchWrap());
    }

    private String approvalStatusLabel(String status) {
        switch (status) {
            case "WAITING": return "Ожидает ответа клиента";
            case "APPROVED": return "Согласовано";
            case "CHANGES_REQUESTED": return "Запрошены изменения";
            default: return "Черновик";
        }
    }

    private void showApprovalEditor(JSONObject project, JSONObject approval) {
        boolean editing = approval != null;
        EditText title = field("Название согласования", false);
        EditText details = field("Что нужно согласовать?", true);
        Spinner status = spinner(new String[] {"DRAFT", "WAITING", "APPROVED", "CHANGES_REQUESTED"}, editing ? approval.optString("status", "DRAFT") : "DRAFT");
        EditText comment = field("Комментарий клиента", true);
        if (editing) {
            title.setText(approval.optString("title", ""));
            details.setText(approval.optString("details", ""));
            comment.setText(approval.optString("clientComment", ""));
        }
        String key = draftKey("approval", editing ? approval.optString("id") : project.optString("id"));
        showForm(editing ? "Изменить согласование" : "Новое согласование", key,
            Arrays.asList(title, details, comment), Collections.singletonList(status), () -> {
                if (value(title).isEmpty()) { title.setError("Введите название"); return; }
                JSONObject body = new JSONObject();
                try { body.put("title", value(title)); body.put("details", value(details)); body.put("clientComment", value(comment)); body.put("status", status.getSelectedItem().toString()); }
                catch (JSONException ignored) { }
                String path = "/api/workspace/projects/" + project.optString("id") + "/approvals" + (editing ? "/" + approval.optString("id") : "");
                runMutation(() -> editing ? api.patch(path, body) : api.post(path, body), "Согласование сохранено.", () -> refreshProjectDetails(project.optString("id")));
            });
    }

    private void showMaterialEditor(JSONObject project, JSONObject material) {
        boolean editing = material != null;
        EditText title = field("Что запросить у клиента?", false);
        EditText details = field("Пояснение (необязательно)", true);
        Spinner status = spinner(new String[] {"WAITING", "RECEIVED"}, editing ? material.optString("status", "WAITING") : "WAITING");
        EditText due = field("Срок, ГГГГ-ММ-ДД (необязательно)", false);
        if (editing) {
            title.setText(material.optString("title", ""));
            details.setText(material.optString("details", ""));
            String date = dateText(material.optString("dueAt", ""));
            due.setText("—".equals(date) ? "" : date);
        }
        String key = draftKey("material", editing ? material.optString("id") : project.optString("id"));
        showForm(editing ? "Изменить материал" : "Запросить материал", key,
            Arrays.asList(title, details, due), Collections.singletonList(status), () -> {
                if (value(title).isEmpty()) { title.setError("Введите название"); return; }
                String dueAt = parseTaskDueDate(value(due));
                if (!value(due).isEmpty() && dueAt == null) { due.setError("Укажите дату в формате ГГГГ-ММ-ДД"); return; }
                JSONObject body = new JSONObject();
                try { body.put("title", value(title)); body.put("details", value(details)); body.put("status", status.getSelectedItem().toString()); body.put("dueAt", dueAt == null ? JSONObject.NULL : dueAt); }
                catch (JSONException ignored) { }
                String path = "/api/workspace/projects/" + project.optString("id") + "/materials" + (editing ? "/" + material.optString("id") : "");
                runMutation(() -> editing ? api.patch(path, body) : api.post(path, body), "Материал сохранён.", () -> refreshProjectDetails(project.optString("id")));
            });
    }

    private void refreshProjectDetails(String projectId) {
        runApi(() -> api.get("/api/workspace"), data -> {
            JSONArray projects = array(data, "projects");
            for (int i = 0; i < projects.length(); i++) {
                JSONObject project = projects.optJSONObject(i);
                if (project != null && projectId.equals(project.optString("id"))) { showProjectDetails(project); return; }
            }
            showSection("projects");
        }, this::showSectionError);
    }

    private String draftKey(String type, String id) {
        return "form:" + type + ":" + (id == null || id.trim().isEmpty() ? "new" : id);
    }

    private void chooseAttachment(String projectId, String contextType, String contextId) {
        if (projectId == null || projectId.isEmpty() || !canEdit() && !("PAYMENT".equals(contextType) && canFinance())) {
            toast("Недостаточно прав для прикрепления файла.");
            return;
        }
        attachmentProjectId = projectId;
        attachmentContextType = contextType;
        attachmentContextId = contextId == null ? "" : contextId;
        attachmentPicker.launch(new String[] {"*/*"});
    }

    private void uploadSelectedAttachment(Uri uri) {
        if (uri == null || attachmentProjectId.isEmpty()) return;
        String fileName = displayName(uri);
        String contentType = supportedFileType(fileName);
        if (contentType == null) {
            toast("Этот формат не поддерживается. Выберите JPG, PNG, WebP, PDF, текстовый файл, таблицу или презентацию.");
            return;
        }
        String projectId = attachmentProjectId;
        String contextType = attachmentContextType;
        String contextId = attachmentContextId;
        if ("PAYMENT".equals(contextType) && !"application/pdf".equals(contentType)) {
            toast("К оплате можно прикрепить только PDF.");
            return;
        }
        EditText caption = field("Подпись (необязательно)", true);
        new AlertDialog.Builder(this).setTitle("Прикрепить файл")
            .setMessage(fileName + " · " + contextType)
            .setView(caption)
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Загрузить", (dialog, which) -> {
                attachmentCaption = value(caption);
                if (attachmentCaption.length() > 500) { toast("Подпись должна быть не длиннее 500 символов."); return; }
                showBusy("Загружаем файл…");
                network.execute(() -> {
                    Exception failure = null;
                    try { api.uploadProjectFile(projectId, uri, fileName, contentType, attachmentCaption, contextType, contextId); }
                    catch (Exception exception) { failure = exception; }
                    Exception result = failure;
                    mainHandler.post(() -> {
                        if (result == null) {
                            toast("Файл прикреплён.");
                            refreshProjectDetails(projectId);
                        } else if (result instanceof AdminApiClient.UncertainUploadException) {
                            toast("Загрузка не подтверждена. Проверьте список файлов проекта на сайте перед повтором.");
                            if (appSettings.areSyncAlertsEnabled()) AdminNotifications.showSyncIssue(this);
                            refreshProjectDetails(projectId);
                        } else showSectionError(result);
                    });
                });
            }).show();
    }

    private String displayName(Uri uri) {
        try (Cursor cursor = getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (column >= 0) {
                    String name = cursor.getString(column);
                    if (name != null && !name.trim().isEmpty()) return name.trim();
                }
            }
        } catch (Exception ignored) { }
        String name = uri.getLastPathSegment();
        return name == null ? "attachment.bin" : name;
    }

    private String supportedFileType(String fileName) {
        String name = fileName.toLowerCase(Locale.ROOT);
        if (name.endsWith(".png")) return "image/png";
        if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
        if (name.endsWith(".webp")) return "image/webp";
        if (name.endsWith(".pdf")) return "application/pdf";
        if (name.endsWith(".txt")) return "text/plain";
        if (name.endsWith(".md")) return "text/markdown";
        if (name.endsWith(".csv")) return "text/csv";
        if (name.endsWith(".doc")) return "application/msword";
        if (name.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        if (name.endsWith(".xls")) return "application/vnd.ms-excel";
        if (name.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (name.endsWith(".ppt")) return "application/vnd.ms-powerpoint";
        if (name.endsWith(".pptx")) return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
        return null;
    }

    private String humanFileSize(String bytes) {
        long size = number(bytes);
        if (size < 1024) return size + " Б";
        if (size < 1024 * 1024) return String.format(Locale.ROOT, "%.0f КБ", size / 1024.0);
        return String.format(Locale.ROOT, "%.1f МБ", size / (1024.0 * 1024.0));
    }

    private void openProjectFile(String projectId, JSONObject file) {
        showBusy("Загружаем файл…");
        network.execute(() -> {
            Exception failure = null;
            byte[] bytes = null;
            File local = null;
            try {
                bytes = api.downloadProjectFile(projectId, file.optString("id"));
                File directory = new File(getCacheDir(), "project-files");
                if (!directory.exists() && !directory.mkdirs()) throw new IOException("Не удалось сохранить временный файл.");
                String safeName = file.optString("fileName", "file").replaceAll("[^A-Za-z0-9._-]", "_");
                if (safeName.isEmpty()) safeName = "file";
                local = File.createTempFile("admin-", "-" + safeName, directory);
                try (FileOutputStream output = new FileOutputStream(local)) { output.write(bytes); }
            } catch (Exception exception) { failure = exception; }
            Exception result = failure;
            File saved = local;
            mainHandler.post(() -> {
                if (result != null) { showSectionError(result); return; }
                try {
                    Uri shareUri = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", saved);
                    Intent open = new Intent(Intent.ACTION_VIEW).setDataAndType(shareUri, file.optString("contentType", "application/octet-stream"))
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(open, "Открыть файл"));
                } catch (Exception exception) { toast("Не найдено приложение для этого типа файла."); }
            });
        });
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
        showForm("Карточка клиента", draftKey("client", client.optString("id")), Arrays.asList(name, phone, company, email, notes), Collections.emptyList(), () -> {
            JSONObject body = new JSONObject();
            try { body.put("name", value(name)); body.put("phone", value(phone)); body.put("company", value(company)); body.put("email", value(email)); body.put("notes", value(notes)); }
            catch (JSONException ignored) { }
            runMutation(() -> api.patch("/api/workspace/clients/" + client.optString("id"), body), "Карточка обновлена.", () -> showSection("clients"));
        });
    }

    private void showInteractionDialog(JSONObject client) {
        EditText summary = field("Что обсудили?", true);
        showForm("Записать контакт", draftKey("contact", client.optString("id")), Arrays.asList(summary), Collections.emptyList(), () -> {
            JSONObject body = new JSONObject();
            try {
                body.put("type", "MESSAGE");
                body.put("channel", "OTHER");
                body.put("summary", value(summary));
                body.put("occurredAt", Instant.now().toString());
                body.put("clientMutationId", UUID.randomUUID().toString());
            } catch (JSONException ignored) { }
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
        String draftKey = draftKey("project", "new");
        bindDraft(form, draftKey, Arrays.asList(title, price, next, notes), Collections.singletonList(clientSpinner));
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
            submitDraft(draftKey, () -> runMutation(() -> api.post("/api/workspace/projects", body), "Проект создан.", () -> showSection("projects")));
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
        String draftKey = draftKey("project", project.optString("id"));
        bindDraft(form, draftKey, Arrays.asList(title, next, notes), Collections.singletonList(status));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Изменить проект").setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            JSONObject body = new JSONObject();
            try { body.put("title", value(title)); body.put("status", status.getSelectedItem().toString()); body.put("nextAction", value(next)); body.put("notes", value(notes)); }
            catch (JSONException ignoredBody) { }
            dialog.dismiss();
            submitDraft(draftKey, () -> runMutation(() -> api.patch("/api/workspace/projects/" + project.optString("id"), body), "Проект обновлён.", () -> showSection("projects")));
        }));
        dialog.show();
    }

    private void showPaymentDialog(JSONObject project) {
        EditText amount = field("Сумма, ₽", false); amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        EditText note = field("Комментарий (необязательно)", true);
        Spinner kind = spinner(new String[] {"ADVANCE", "PARTIAL", "FINAL"}, "PARTIAL");
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(24), dp(10), dp(24), dp(4));
        form.addView(amount, matchWrap()); form.addView(kind, topMargin(matchWrap(), 8)); form.addView(note, topMargin(matchWrap(), 8));
        String draftKey = draftKey("payment", project.optString("id"));
        bindDraft(form, draftKey, Arrays.asList(amount, note), Collections.singletonList(kind));
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Добавить оплату").setView(form).setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String kopecks = toKopecks(value(amount));
            if (kopecks == null || new BigInteger(kopecks).signum() <= 0) { amount.setError("Введите положительную сумму"); return; }
            JSONObject body = new JSONObject();
            try { body.put("amountKopecks", kopecks); body.put("kind", kind.getSelectedItem().toString()); body.put("paidAt", LocalDate.now().toString()); body.put("note", value(note)); }
            catch (JSONException ignoredBody) { }
            dialog.dismiss();
            submitDraft(draftKey, () -> runMutation(() -> api.post("/api/workspace/projects/" + project.optString("id") + "/payments", body), "Оплата записана.", () -> showSection("finance")));
        }));
        dialog.show();
    }

    private void showExpenseDialog(JSONObject project) {
        EditText title = field("За что расход?", false);
        EditText amount = field("Сумма, ₽", false); amount.setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
        showForm("Добавить расход", draftKey("expense", project.optString("id")), Arrays.asList(title, amount), Collections.emptyList(), () -> {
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
        showForm("Новый пункт чек-листа", draftKey("check", project.optString("id")), Arrays.asList(title), Collections.emptyList(), () -> {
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
        showForm("Изменить шаблон", draftKey("template", item.optString("id")), Arrays.asList(title, description), Collections.emptyList(), () -> {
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

    private void registerConnectivityMonitor() {
        connectivityManager = (ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
        if (connectivityManager == null) return;
        connectivityCallback = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network network) {
                mainHandler.postDelayed(() -> {
                    if (unlocked && api != null && api.hasValidatedInternet()) attemptQueuedSync();
                }, 900L);
            }
            @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
                if (capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) {
                    mainHandler.post(() -> { if (unlocked) attemptQueuedSync(); });
                }
            }
        };
        try { connectivityManager.registerDefaultNetworkCallback(connectivityCallback); }
        catch (Exception ignored) { connectivityCallback = null; }
    }

    private void attemptQueuedSync() {
        if (!unlocked || api == null || syncingOutbox || api.queuedMutationCount() == 0 || !api.hasValidatedInternet()) return;
        syncingOutbox = true;
        network.execute(() -> {
            int delivered = api.flushQueuedMutations();
            mainHandler.post(() -> {
                syncingOutbox = false;
                updateSyncBanner(false, "");
                if (delivered > 0) {
                    toast("Отправлено изменений: " + delivered);
                    if (unlocked) showSection(currentSection.equals("sync") ? "overview" : currentSection);
                }
            });
        });
    }

    private void updateSyncBanner(boolean offline, String cachedAt) {
        if (syncBanner == null) return;
        if (!unlocked) { syncBanner.setVisibility(View.GONE); return; }
        JSONArray pending = offlineStore == null ? new JSONArray() : offlineStore.pending();
        int queued = 0;
        int uncertain = 0;
        int failed = 0;
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item == null) continue;
            switch (item.optString("state")) {
                case "QUEUED": queued++; break;
                case "UNCERTAIN": uncertain++; break;
                case "FAILED": failed++; break;
                default: break;
            }
        }
        int drafts = offlineStore == null ? 0 : offlineStore.draftCount();
        if (!offline && queued == 0 && uncertain == 0 && failed == 0 && drafts == 0) {
            syncBanner.setVisibility(View.GONE);
            return;
        }
        StringBuilder text = new StringBuilder();
        if (offline) {
            text.append("Офлайн");
            if (cachedAt != null && !cachedAt.isEmpty()) text.append(" · данные на ").append(formatSyncTime(cachedAt));
        } else if (uncertain > 0) text.append("Нужно проверить результат на сайте");
        if (queued > 0) appendStatus(text, "ожидают отправки: " + queued);
        if (uncertain > 0) appendStatus(text, "результат не подтверждён: " + uncertain);
        if (failed > 0) appendStatus(text, "ошибки: " + failed);
        if (drafts > 0) appendStatus(text, "черновики: " + drafts);
        syncBanner.setText(text.toString());
        syncBanner.setBackground(shape(uncertain > 0 || failed > 0 ? palette.danger : palette.accent, palette.accent, dp(0), 0));
        syncBanner.setVisibility(View.VISIBLE);
    }

    private void appendStatus(StringBuilder text, String value) {
        if (text.length() > 0) text.append("  ·  ");
        text.append(value);
    }

    private String formatSyncTime(String value) {
        try {
            long time = Long.parseLong(value);
            return java.time.format.DateTimeFormatter.ofPattern("dd.MM HH:mm", Locale.forLanguageTag("ru-RU"))
                .withZone(ZoneId.of("Europe/Moscow")).format(Instant.ofEpochMilli(time));
        } catch (Exception ignored) { return "последняя копия"; }
    }

    private void showSyncScreen() {
        if (!unlocked) return;
        currentSection = "sync";
        buildNavigation();
        toolbarTitle.setText("Синхронизация");
        LinearLayout page = pageWithHeading("Синхронизация", api != null && api.hasValidatedInternet()
            ? "Подключение к серверу доступно" : "Нет подтверждённого подключения к интернету");
        JSONArray pending = api == null ? new JSONArray() : api.pendingMutations();
        int queued = 0;
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item != null && "QUEUED".equals(item.optString("state"))) queued++;
        }
        JSONObject cached = api == null ? null : api.cachedWorkspace();
        addInfoCard(page, "Локальные данные",
            cached == null ? "Сохранённой копии рабочей зоны пока нет." : "Последнее обновление: " + formatSyncTime(cached.optString("_cachedAt", "")) + ". Копия зашифрована на этом устройстве.");
        addInfoCard(page, "Черновики", "Сохранено локально: " + (offlineStore == null ? 0 : offlineStore.draftCount()) + ". Формы восстановят их при следующем открытии.");
        if (queued > 0) {
            Button send = button(api.hasValidatedInternet() ? "Отправить безопасно ожидающие изменения" : "Ожидают подключения: " + queued, palette.accent, true);
            send.setEnabled(api.hasValidatedInternet());
            page.addView(send, topMargin(matchWrap(), 10));
            send.setOnClickListener(view -> {
                showBusy("Синхронизируем очередь…");
                network.execute(() -> {
                    int delivered = api.flushQueuedMutations();
                    mainHandler.post(() -> {
                        updateSyncBanner(false, "");
                        toast(delivered > 0 ? "Отправлено изменений: " + delivered : "Новых подтверждённых отправок нет.");
                        showSyncScreen();
                    });
                });
            });
        }
        if (pending.length() == 0) page.addView(emptyText("Очередь изменений пуста."), matchWrap());
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item == null) continue;
            String id = item.optString("id", "");
            String state = item.optString("state", "UNCERTAIN");
            String stateLabel = "QUEUED".equals(state) ? "Не отправлялось — безопасно повторить"
                : "FAILED".equals(state) ? "Сервер отклонил запрос"
                : "Неизвестно, принял ли сервер запрос";
            LinearLayout card = cardBox();
            card.addView(label(stateLabel, 16, "UNCERTAIN".equals(state) ? palette.danger : palette.text, true), matchWrap());
            card.addView(label(item.optString("method", "") + " · " + item.optString("path", ""), 12, palette.muted, false), topMargin(matchWrap(), 5));
            String message = item.optString("message", "");
            if (message.isEmpty() && "UNCERTAIN".equals(state)) message = "Проверьте сайт вручную перед повтором. Дубликаты сервером не исключены.";
            if (!message.isEmpty()) card.addView(label(message, 13, palette.muted, false), topMargin(matchWrap(), 5));
            if ("QUEUED".equals(state)) addCardAction(card, api.hasValidatedInternet() ? "Повторить отправку" : "Ждёт интернет", () -> retryQueued(id));
            else addCardAction(card, "Убрать после проверки сайта", () -> confirmDismissPending(id, state));
            page.addView(card, matchWrap());
        }
        addAction(page, "← К обзору", () -> showSection("overview"));
        showStage(scroll(page));
        updateSyncBanner(false, "");
    }

    private void retryQueued(String id) {
        if (api == null || !api.hasValidatedInternet()) { toast("Нет подтверждённого интернет-соединения."); return; }
        showBusy("Отправляем изменение…");
        network.execute(() -> {
            Exception failure = null;
            try { api.retryQueuedMutation(id); } catch (Exception exception) { failure = exception; }
            Exception result = failure;
            mainHandler.post(() -> {
                updateSyncBanner(false, "");
                if (result == null) toast("Сервер подтвердил сохранение.");
                else if (result instanceof AdminApiClient.QueuedMutationException) toast("Изменение осталось в очереди.");
                else if (result instanceof AdminApiClient.UncertainMutationException) {
                    toast("Сервер мог сохранить запрос — сначала проверьте сайт.");
                    if (appSettings.areSyncAlertsEnabled()) AdminNotifications.showSyncIssue(this);
                } else toast(errorMessage(result));
                showSyncScreen();
            });
        });
    }

    private void confirmDismissPending(String id, String state) {
        String text = "UNCERTAIN".equals(state)
            ? "Это удалит только локальную запись. Если сайт не сохранил запрос, действие придётся выполнить заново вручную."
            : "Убрать сохранённую ошибку из локального списка? Черновик формы останется на устройстве.";
        new AlertDialog.Builder(this).setTitle("Убрать из очереди?").setMessage(text)
            .setNegativeButton("Оставить", null)
            .setPositiveButton("Убрать", (dialog, which) -> {
                api.dismissPendingMutation(id);
                updateSyncBanner(false, "");
                showSyncScreen();
            }).show();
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
            @Override public void onTaskRemindersChanged(boolean enabled) {
                appSettings.setTaskRemindersEnabled(enabled);
                if (enabled) ensureNotificationPermission("tasks");
                else AdminNotifications.cancelDailyTaskReminder(NativeAdminActivity.this);
                AdminNotifications.scheduleDailyTaskReminder(NativeAdminActivity.this, appSettings);
                showSettingsScreen();
            }
            @Override public void onSyncAlertsChanged(boolean enabled) {
                appSettings.setSyncAlertsEnabled(enabled);
                if (enabled) ensureNotificationPermission("sync");
                showSettingsScreen();
            }
            @Override public void onReminderHourChanged(int hour) {
                appSettings.setReminderHour(hour);
                AdminNotifications.scheduleDailyTaskReminder(NativeAdminActivity.this, appSettings);
            }
            @Override public void onLockNowRequested() { lockWorkspace(); }
            @Override public boolean canUseBiometrics() { return biometricAccess.isAvailable(); }
        });
        showStage(screen);
    }

    private PinSecurityDialogs securityDialogs() { return new PinSecurityDialogs(this, appSettings, palette); }

    private String requestedNotificationSetting;

    private void ensureNotificationPermission(String setting) {
        if (android.os.Build.VERSION.SDK_INT < 33 || AdminNotifications.canNotify(this)) return;
        requestedNotificationSetting = setting;
        ActivityCompat.requestPermissions(this, new String[] {Manifest.permission.POST_NOTIFICATIONS}, 4201);
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != 4201) return;
        boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
        if (!granted) {
            if ("tasks".equals(requestedNotificationSetting)) {
                appSettings.setTaskRemindersEnabled(false);
                AdminNotifications.cancelDailyTaskReminder(this);
            }
            if ("sync".equals(requestedNotificationSetting)) appSettings.setSyncAlertsEnabled(false);
            toast("Android не разрешил уведомления. Их можно включить в системных настройках приложения.");
        }
        requestedNotificationSetting = null;
        showSettingsScreen();
    }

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
        String draftKey = activeDraftKey;
        activeDraftKey = null;
        showBusy("Сохраняем…");
        runApi(request, result -> {
            clearDraftAfterSuccess(draftKey);
            toast(success);
            reload.run();
        }, exception -> {
            if (draftKey != null && exception instanceof AdminApiClient.QueuedMutationException) {
                api.linkPendingDraft(((AdminApiClient.QueuedMutationException) exception).mutationId, draftKey);
            }
            showSectionError(exception);
        });
    }

    private void clearDraftAfterSuccess(String key) {
        if (key == null || offlineStore == null) return;
        Runnable pendingSave = draftSaveTasks.remove(key);
        if (pendingSave != null) mainHandler.removeCallbacks(pendingSave);
        try { offlineStore.clearDraft(key); }
        catch (RuntimeException exception) { toast("Изменение сохранено, но локальный черновик не удалось удалить."); }
        updateSyncBanner(false, "");
    }

    private void runApi(Callable<JSONObject> request, Consumer<JSONObject> success, Consumer<Exception> failure) {
        network.execute(() -> {
            try {
                JSONObject result = request.call();
                mainHandler.post(() -> {
                    updateSyncBanner(result.optBoolean("_offline"), result.optString("_cachedAt", ""));
                    success.accept(result);
                });
            } catch (Exception exception) {
                mainHandler.post(() -> {
                    if (exception instanceof AdminApiClient.QueuedMutationException) updateSyncBanner(true, "");
                    else if (exception instanceof AdminApiClient.UncertainMutationException) {
                        updateSyncBanner(false, "");
                        if (appSettings.areSyncAlertsEnabled()) AdminNotifications.showSyncIssue(this);
                    }
                    failure.accept(exception);
                });
            }
        });
    }

    private void handleSessionFailure(Exception exception) {
        if (exception instanceof AdminApiClient.ApiException && ((AdminApiClient.ApiException) exception).statusCode == 401) {
            showLogin("Сессия завершена. Войдите снова.");
            return;
        }
        JSONObject saved = api == null ? null : api.savedIdentity();
        JSONObject cached = api == null ? null : api.cachedWorkspace();
        if (api != null && api.isTransportFailure(exception) && saved != null && cached != null) {
            username = saved.optString("username", "");
            role = saved.optString("role", "VIEWER");
            updateSyncBanner(true, cached.optString("_cachedAt", ""));
            showGate(appSettings.hasPin() ? false : true);
            return;
        }
        showLogin("Не получилось проверить сессию: " + errorMessage(exception));
    }

    private void showSectionError(Exception exception) {
        if (exception instanceof AdminApiClient.QueuedMutationException) {
            toast("Нет сети: изменение сохранено локально и будет отправлено после подключения.");
            showSyncScreen();
            return;
        }
        if (exception instanceof AdminApiClient.UncertainMutationException) {
            toast("Проверьте запись на сайте перед повтором — сервер мог её сохранить.");
            showSyncScreen();
            return;
        }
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
            else {
                scheduleInactivityLock();
                AdminNotifications.scheduleDailyTaskReminder(this, appSettings);
                attemptQueuedSync();
            }
        }
    }

    @Override protected void onDestroy() {
        mainHandler.removeCallbacks(inactivityLock);
        for (Runnable save : draftSaveTasks.values()) mainHandler.removeCallbacks(save);
        draftSaveTasks.clear();
        if (connectivityManager != null && connectivityCallback != null) {
            try { connectivityManager.unregisterNetworkCallback(connectivityCallback); } catch (Exception ignored) { }
        }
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
        showForm(title, draftKey("named", title.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9а-яё]+", "-")),
            fields, Collections.emptyList(), submit);
    }

    private void showForm(String title, String key, List<EditText> fields, List<Spinner> spinners, Runnable submit) {
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(10), dp(24), dp(4));
        for (EditText field : fields) {
            LinearLayout.LayoutParams params = matchWrap();
            if (form.getChildCount() > 0) params.topMargin = dp(8);
            form.addView(field, params);
        }
        for (Spinner spinner : spinners) {
            LinearLayout.LayoutParams params = matchWrap();
            if (form.getChildCount() > 0) params.topMargin = dp(8);
            form.addView(spinner, params);
        }
        bindDraft(form, key, fields, spinners);
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle(title).setView(form)
            .setNegativeButton("Отмена", null).setPositiveButton("Сохранить", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            dialog.dismiss();
            submitDraft(key, submit);
        }));
        dialog.show();
    }

    private void submitDraft(String key, Runnable action) {
        Runnable save = draftSaveTasks.get(key);
        if (save != null) {
            mainHandler.removeCallbacks(save);
            save.run();
        }
        String previous = activeDraftKey;
        activeDraftKey = key;
        try { action.run(); }
        finally { activeDraftKey = previous; }
    }

    private void bindDraft(LinearLayout form, String key, List<EditText> fields, List<Spinner> spinners) {
        JSONObject saved = offlineStore == null ? null : offlineStore.draft(key);
        boolean restored = saved != null;
        if (saved != null) {
            JSONArray fieldValues = saved.optJSONArray("fields");
            if (fieldValues != null) {
                for (int i = 0; i < Math.min(fields.size(), fieldValues.length()); i++) fields.get(i).setText(fieldValues.optString(i, ""));
            }
            JSONArray spinnerValues = saved.optJSONArray("spinners");
            if (spinnerValues != null) {
                for (int i = 0; i < Math.min(spinners.size(), spinnerValues.length()); i++) {
                    int position = spinnerValues.optInt(i, 0);
                    if (position >= 0 && position < spinners.get(i).getCount()) spinners.get(i).setSelection(position);
                }
            }
        }
        if (restored) {
            TextView restoredLabel = label("Черновик восстановлен с этого устройства и сохраняется автоматически.", 12, palette.muted, false);
            LinearLayout.LayoutParams params = matchWrap();
            params.bottomMargin = dp(6);
            form.addView(restoredLabel, 0, params);
        }
        Runnable old = draftSaveTasks.remove(key);
        if (old != null) mainHandler.removeCallbacks(old);
        Runnable save = () -> {
            if (offlineStore == null) return;
            JSONObject values = new JSONObject();
            JSONArray fieldValues = new JSONArray();
            for (EditText field : fields) fieldValues.put(field.getText().toString());
            JSONArray spinnerValues = new JSONArray();
            for (Spinner spinner : spinners) spinnerValues.put(spinner.getSelectedItemPosition());
            try {
                values.put("fields", fieldValues);
                values.put("spinners", spinnerValues);
                offlineStore.saveDraft(key, values);
                updateSyncBanner(false, "");
            } catch (Exception exception) {
                toast("Не удалось сохранить черновик на устройстве.");
            }
        };
        draftSaveTasks.put(key, save);
        Runnable scheduleSave = () -> {
            mainHandler.removeCallbacks(save);
            mainHandler.postDelayed(save, 650L);
        };
        for (EditText field : fields) field.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) { }
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) { scheduleSave.run(); }
            @Override public void afterTextChanged(Editable text) { }
        });
        for (Spinner spinner : spinners) spinner.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(AdapterView<?> parent, View view, int position, long id) { scheduleSave.run(); }
            @Override public void onNothingSelected(AdapterView<?> parent) { }
        });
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
    private String dateTimeText(String date) {
        if (date == null || date.isEmpty() || "null".equals(date)) return "—";
        try { return DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm", Locale.forLanguageTag("ru-RU"))
            .withZone(ZoneId.of("Europe/Moscow")).format(Instant.parse(date)) + " МСК"; }
        catch (Exception ignored) { return dateText(date); }
    }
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
