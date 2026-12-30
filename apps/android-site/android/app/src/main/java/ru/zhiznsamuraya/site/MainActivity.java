package ru.zhiznsamuraya.site;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputFilter;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native public-site experience backed by the same public API as the website. */
public final class MainActivity extends ComponentActivity {
    private static final int INK = Color.rgb(48, 39, 57);
    private static final int PLUM = Color.rgb(86, 45, 67);
    private static final int ROSE = Color.rgb(143, 61, 85);
    private static final int PAPER = Color.rgb(250, 247, 243);
    private static final int MUTED = Color.rgb(112, 101, 109);
    private static final int WHITE = Color.WHITE;
    private static final String[] DATA_KEYS = {"prices", "portfolio", "reviews", "announcement"};
    private static final String[] DATA_PATHS = {
        "/api/public/service-prices",
        "/api/public/portfolio",
        "/api/public/reviews",
        "/api/public/homepage-announcement"
    };

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService network = Executors.newFixedThreadPool(4);
    private final JSONArray[] data = {new JSONArray(), new JSONArray(), new JSONArray(), new JSONArray()};
    private final boolean[] hasData = new boolean[4];
    private final Bundle formDraft = new Bundle();
    private ApiClient api;
    private String siteUrl;
    private String currentScreen = "home";
    private String returnScreen = "home";
    private String prefillService = "";
    private int pendingRequests;
    private int failedRequests;
    private boolean destroyed;
    private boolean submittingForm;

    private LinearLayout root;
    private LinearLayout header;
    private TextView syncLabel;
    private FrameLayout screenFrame;
    private LinearLayout navigation;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(PLUM);
        getWindow().setNavigationBarColor(PLUM);
        getWindow().getDecorView().setSystemUiVisibility(0);
        buildShell();
        readConfiguration();
        readCachedData();
        showScreen("home");
        refreshPublicData(false);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if ("privacy".equals(currentScreen)) {
                    showScreen(returnScreen);
                } else if ("lead".equals(currentScreen) || "review-form".equals(currentScreen)) {
                    showScreen(returnScreen);
                } else if (!"home".equals(currentScreen)) {
                    showScreen("home");
                } else {
                    finish();
                }
            }
        });
    }

    private void buildShell() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(PAPER);
        header = new LinearLayout(this);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding(dp(16), dp(10), dp(12), dp(10));
        header.setBackgroundColor(PLUM);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.brand_mark);
        mark.setScaleType(ImageView.ScaleType.FIT_CENTER);
        header.addView(mark, new LinearLayout.LayoutParams(dp(42), dp(42)));
        LinearLayout brandText = new LinearLayout(this);
        brandText.setOrientation(LinearLayout.VERTICAL);
        brandText.setPadding(dp(9), 0, dp(6), 0);
        TextView brand = text("Жизнь самурая", 16, WHITE, true);
        TextView subBrand = text("Сайты для бизнеса", 11, Color.rgb(239, 218, 224), false);
        brandText.addView(brand);
        brandText.addView(subBrand);
        header.addView(brandText, new LinearLayout.LayoutParams(0, -2, 1));
        Button refresh = new Button(this);
        refresh.setText("Обновить");
        refresh.setTextSize(12);
        refresh.setTextColor(WHITE);
        refresh.setAllCaps(false);
        refresh.setPadding(dp(8), 0, dp(8), 0);
        refresh.setBackground(tint(PLUM, 18, Color.rgb(131, 91, 107)));
        refresh.setOnClickListener(view -> refreshPublicData(true));
        header.addView(refresh, new LinearLayout.LayoutParams(-2, dp(40)));
        root.addView(header, new LinearLayout.LayoutParams(-1, -2));

        syncLabel = text("Подключаем сайт…", 11, MUTED, false);
        syncLabel.setPadding(dp(16), dp(7), dp(16), dp(7));
        syncLabel.setBackgroundColor(Color.rgb(244, 237, 235));
        root.addView(syncLabel, new LinearLayout.LayoutParams(-1, -2));

        screenFrame = new FrameLayout(this);
        root.addView(screenFrame, new LinearLayout.LayoutParams(-1, 0, 1));
        navigation = new LinearLayout(this);
        navigation.setGravity(Gravity.CENTER);
        navigation.setBackgroundColor(WHITE);
        navigation.setElevation(dp(8));
        root.addView(navigation, new LinearLayout.LayoutParams(-1, dp(58)));
        setContentView(root);
    }

    private void readConfiguration() {
        try (InputStream input = getAssets().open("mobile.json")) {
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            byte[] buffer = new byte[2048];
            int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            JSONObject config = new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
            siteUrl = config.getString("url");
            api = new ApiClient(siteUrl);
        } catch (Exception error) {
            api = null;
            siteUrl = null;
            syncLabel.setText("Не удалось прочитать HTTPS-настройку сайта.");
        }
    }

    private void readCachedData() {
        android.content.SharedPreferences preferences = getSharedPreferences("public_site_cache", MODE_PRIVATE);
        for (int i = 0; i < DATA_KEYS.length; i++) {
            String cached = preferences.getString(DATA_KEYS[i], null);
            if (cached == null) continue;
            try {
                data[i] = new JSONObject(cached).optJSONArray("items") == null
                    ? new JSONArray().put(new JSONObject(cached))
                    : new JSONObject(cached).optJSONArray("items");
                if (i == 3) {
                    JSONObject root = new JSONObject(cached);
                    data[i] = new JSONArray().put(root.optJSONObject("announcement") == null
                        ? JSONObject.NULL : root.optJSONObject("announcement"));
                }
                hasData[i] = true;
            } catch (Exception ignored) {
                hasData[i] = false;
            }
        }
        if (anyCachedData()) syncLabel.setText("Сохранённые данные · обновляем с сайта…");
    }

    private boolean anyCachedData() {
        for (boolean value : hasData) if (value) return true;
        return false;
    }

    private void refreshPublicData(boolean showToast) {
        if (api == null) {
            syncLabel.setText("Нет корректного HTTPS-адреса сайта.");
            if (showToast) toast("Проверьте адрес сайта в настройках приложения.");
            return;
        }
        pendingRequests = DATA_PATHS.length;
        failedRequests = 0;
        syncLabel.setText("Обновляем цены, работы и отзывы с сайта…");
        for (int i = 0; i < DATA_PATHS.length; i++) {
            final int index = i;
            network.execute(() -> {
                JSONObject response = null;
                try {
                    response = api.get(DATA_PATHS[index]);
                    getSharedPreferences("public_site_cache", MODE_PRIVATE).edit()
                        .putString(DATA_KEYS[index], response.toString()).apply();
                } catch (Exception ignored) {
                    // Keep the last successful public snapshot for offline viewing.
                }
                final JSONObject result = response;
                mainHandler.post(() -> {
                    if (destroyed) return;
                    if (result != null) {
                        if (index == 3) {
                            JSONObject announcement = result.optJSONObject("announcement");
                            data[index] = new JSONArray().put(announcement == null ? JSONObject.NULL : announcement);
                        } else {
                            JSONArray items = result.optJSONArray("items");
                            data[index] = items == null ? new JSONArray() : items;
                        }
                        hasData[index] = true;
                    } else {
                        failedRequests++;
                    }
                    pendingRequests--;
                    if (pendingRequests == 0) {
                        if (failedRequests == 0) {
                            syncLabel.setText("Данные сайта обновлены только что");
                            if (showToast) toast("Данные обновлены с сайта");
                        } else if (anyCachedData()) {
                            syncLabel.setText("Нет связи с сайтом · показаны последние сохранённые данные");
                            if (showToast) toast("Показаны сохранённые данные. Проверьте подключение.");
                        } else {
                            syncLabel.setText("Не удалось связаться с сайтом · нажмите «Обновить»");
                            if (showToast) toast("Сайт временно недоступен. Попробуйте позже.");
                        }
                    }
                    if (!"lead".equals(currentScreen) && !"review-form".equals(currentScreen)
                            && !"privacy".equals(currentScreen)) showScreen(currentScreen);
                });
            });
        }
    }

    private void showScreen(String screen) {
        currentScreen = screen;
        screenFrame.removeAllViews();
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(18), dp(17), dp(18), dp(26));
        page.setBackgroundColor(PAPER);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(false);
        scroll.setClipToPadding(false);
        scroll.addView(page, new ScrollView.LayoutParams(-1, -2));
        screenFrame.addView(scroll, new FrameLayout.LayoutParams(-1, -1));
        switch (screen) {
            case "services": renderServices(page); break;
            case "portfolio": renderPortfolio(page); break;
            case "reviews": renderReviews(page); break;
            case "lead": renderLeadForm(page); break;
            case "review-form": renderReviewForm(page); break;
            case "privacy": renderPrivacy(page); break;
            default: currentScreen = "home"; renderHome(page); break;
        }
        renderNavigation();
    }

    private void renderNavigation() {
        navigation.removeAllViews();
        String[][] tabs = {
            {"home", "Главная"}, {"services", "Услуги"}, {"portfolio", "Работы"},
            {"reviews", "Отзывы"}, {"lead", "Заявка"}
        };
        String selected = currentScreen;
        if ("lead".equals(selected) || "review-form".equals(selected) || "privacy".equals(selected)) selected = "lead";
        for (String[] tab : tabs) {
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setPadding(dp(2), dp(5), dp(2), dp(4));
            TextView label = text(tab[1], 10, tab[0].equals(selected) ? ROSE : MUTED, tab[0].equals(selected));
            label.setGravity(Gravity.CENTER);
            item.addView(label);
            item.setOnClickListener(view -> {
                if ("lead".equals(tab[0])) {
                    returnScreen = "home";
                    showScreen("lead");
                } else {
                    showScreen(tab[0]);
                }
            });
            navigation.addView(item, new LinearLayout.LayoutParams(0, -1, 1));
        }
    }

    private void renderHome(LinearLayout page) {
        TextView eyebrow = text("СОЗДАНИЕ САЙТОВ ДЛЯ БИЗНЕСА", 11, ROSE, true);
        eyebrow.setLetterSpacing(0.06f);
        page.addView(eyebrow, bottom(8));
        page.addView(text("Сайт, который понятно расскажет о вашем деле", 28, INK, true), bottom(9));
        page.addView(text("Продуманный формат, честные цены и понятный путь от идеи до запуска.", 16, MUTED, false), bottom(16));
        Button start = primaryButton("Обсудить мой проект", () -> {
            returnScreen = "home";
            showScreen("lead");
        });
        page.addView(start, bottom(17));

        JSONObject announcement = data[3].length() > 0 ? data[3].optJSONObject(0) : null;
        if (announcement != null && announcement.has("text")) {
            LinearLayout banner = card();
            banner.setBackground(tint(Color.rgb(246, 234, 232), 18, Color.rgb(246, 234, 232)));
            banner.addView(text("НОВОСТЬ С САЙТА", 10, ROSE, true), bottom(6));
            banner.addView(text(announcement.optString("text"), 15, INK, true), bottom(5));
            if (announcement.has("targetAt")) banner.addView(text("Срок: " + dateOnly(announcement.optString("targetAt")), 12, MUTED, false));
            page.addView(banner, bottom(17));
        }

        page.addView(sectionTitle("Подходящий формат — без сюрпризов"), bottom(8));
        page.addView(text("Собираем задачу, показываем варианты и заранее проговариваем объём работ, цену и сроки. Можно начать с небольшого сайта и развивать его дальше.", 14, MUTED, false), bottom(11));
        addSummaryCard(page, "Услуги и цены", data[0].length() + " актуальных предложений с сайта", "services", "Смотреть услуги");
        addSummaryCard(page, "Примеры работ", data[1].length() + " проектов в портфолио", "portfolio", "Открыть портфолио");
        addSummaryCard(page, "Отзывы", data[2].length() + " опубликованных отзывов", "reviews", "Читать отзывы");

        page.addView(sectionTitle("Как мы работаем"), bottom(9));
        addStep(page, "01", "Разбираемся в задаче", "Обсуждаем бизнес, аудиторию и то, что сайт должен изменить.");
        addStep(page, "02", "Собираем решение", "Выбираем формат, содержание и визуальное направление.");
        addStep(page, "03", "Запускаем и развиваем", "Проверяем результат, публикуем сайт и при необходимости улучшаем его.");

        page.addView(sectionTitle("Частые вопросы"), bottom(8));
        addFaq(page, "Сколько стоит сайт?", "Стоимость зависит от формата и объёма. Откройте раздел «Услуги»: цены и предложения загружаются с сайта.");
        addFaq(page, "Когда можно начать?", "Оставьте заявку — обсудим задачу, доступность и реалистичный срок до начала работ.");
        addFaq(page, "Что подготовить?", "Достаточно кратко описать бизнес и цель. Тексты, фотографии и материалы можно уточнить позже.");
        page.addView(text("Подробные условия и актуальные материалы смотрите на сайте проекта.", 12, MUTED, false), top(14));
    }

    private void renderServices(LinearLayout page) {
        page.addView(sectionTitle("Услуги и цены"), bottom(6));
        page.addView(text("Каталог загружается с публичной страницы сайта. Обновите данные, чтобы увидеть свежие предложения.", 14, MUTED, false), bottom(14));
        if (data[0].length() == 0) {
            addEmptyState(page, "Цены пока недоступны", "Проверьте интернет и попробуйте обновить данные.");
            return;
        }
        String previousCategory = "";
        for (int i = 0; i < data[0].length(); i++) {
            JSONObject item = data[0].optJSONObject(i);
            if (item == null) continue;
            String category = item.optString("category", "").trim();
            if (!category.isEmpty() && !category.equals(previousCategory)) {
                page.addView(text(category, 13, ROSE, true), top(10));
                previousCategory = category;
            }
            LinearLayout box = card();
            String serviceTitle = item.optString("title", "Услуга");
            box.addView(text(serviceTitle, 18, INK, true), bottom(7));
            String description = item.optString("description", "").trim();
            if (!description.isEmpty()) box.addView(text(description, 14, MUTED, false), bottom(9));
            String promo = item.optString("promotionPriceKopecks", "");
            boolean hasPromo = !item.isNull("promotionPriceKopecks") && !promo.isEmpty() && !"null".equals(promo);
            String price = hasPromo ? "Цена по предложению: " + formatPrice(promo) : "Стоимость: " + formatPrice(item.optString("priceKopecks", ""));
            box.addView(text(price, 17, ROSE, true), bottom(4));
            if (hasPromo && !item.isNull("promotionEndsOn")) box.addView(text("Предложение до " + dateOnly(item.optString("promotionEndsOn")), 12, MUTED, false), bottom(4));
            String time = item.optString("estimatedTime", "").trim();
            if (!time.isEmpty()) box.addView(text("Срок: " + time, 13, MUTED, false), bottom(11));
            box.addView(primaryButton("Обсудить этот формат", () -> {
                returnScreen = "services";
                prefillService = serviceTitle;
                showScreen("lead");
            }));
            page.addView(box, bottom(10));
        }
    }

    private void renderPortfolio(LinearLayout page) {
        page.addView(sectionTitle("Портфолио"), bottom(6));
        page.addView(text("Публичные примеры работ с сайта — описания и изображения обновляются при подключении.", 14, MUTED, false), bottom(14));
        if (data[1].length() == 0) {
            addEmptyState(page, "Портфолио пока недоступно", "Попробуйте обновить данные позже.");
            return;
        }
        for (int i = 0; i < data[1].length(); i++) {
            JSONObject item = data[1].optJSONObject(i);
            if (item == null) continue;
            LinearLayout box = card();
            String imageUrl = item.optString("imageUrl", "");
            if (!imageUrl.isEmpty() && !"null".equals(imageUrl)) addPortfolioImage(box, imageUrl);
            String badge = item.optString("badge", "").trim();
            if (!badge.isEmpty()) box.addView(text(badge.toUpperCase(new Locale("ru", "RU")), 10, ROSE, true), bottom(5));
            box.addView(text(item.optString("title", "Проект"), 19, INK, true), bottom(7));
            String description = item.optString("description", "").trim();
            if (!description.isEmpty()) box.addView(text(description, 14, MUTED, false), bottom(8));
            JSONArray highlights = item.optJSONArray("highlights");
            if (highlights != null) {
                for (int j = 0; j < highlights.length(); j++) {
                    String value = highlights.optString(j, "").trim();
                    if (!value.isEmpty()) box.addView(text("•  " + value, 13, INK, false), bottom(3));
                }
            }
            page.addView(box, bottom(11));
        }
    }

    private void renderReviews(LinearLayout page) {
        page.addView(sectionTitle("Отзывы клиентов"), bottom(6));
        page.addView(text("Здесь — только отзывы, опубликованные после проверки. Отправленный отзыв не появляется автоматически.", 14, MUTED, false), bottom(13));
        page.addView(primaryButton("Оставить отзыв", () -> {
            returnScreen = "reviews";
            showScreen("review-form");
        }), bottom(14));
        if (data[2].length() == 0) {
            addEmptyState(page, "Пока нет опубликованных отзывов", "Вы можете оставить отзыв — сначала его проверит владелец сайта.");
            return;
        }
        for (int i = 0; i < data[2].length(); i++) {
            JSONObject item = data[2].optJSONObject(i);
            if (item == null) continue;
            LinearLayout box = card();
            box.addView(text("«" + item.optString("reviewText", "") + "»", 15, INK, false), bottom(11));
            String name = item.optString("displayName", "Клиент");
            String date = item.isNull("publishedAt") ? "" : dateOnly(item.optString("publishedAt"));
            box.addView(text(date.isEmpty() ? name : name + " · " + date, 12, ROSE, true));
            page.addView(box, bottom(10));
        }
    }

    private void renderLeadForm(LinearLayout page) {
        page.addView(sectionTitle("Обсудить проект"), bottom(6));
        page.addView(text("Расскажите, что нужно вашему бизнесу. Заявка отправится в ту же рабочую систему, что и форма на сайте.", 14, MUTED, false), bottom(14));
        EditText name = field("Ваше имя", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_WORDS, 120);
        EditText phone = field("Номер телефона", InputType.TYPE_CLASS_PHONE, 32);
        EditText business = field("Сфера деятельности (необязательно)", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, 180);
        EditText details = field("Что хотите создать или улучшить?", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE, 900);
        details.setMinLines(4);
        details.setGravity(Gravity.TOP | Gravity.START);
        EditText materials = field("Какие материалы уже есть? (необязательно)", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, 220);
        EditText timeline = field("Желаемый срок (необязательно)", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES, 140);
        List<String> options = new ArrayList<>();
        options.add("Пока не выбрал(а) формат");
        for (int i = 0; i < data[0].length(); i++) {
            JSONObject offer = data[0].optJSONObject(i);
            if (offer != null) options.add(offer.optString("title", "Услуга"));
        }
        Spinner service = new Spinner(this);
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item, options);
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        service.setAdapter(adapter);
        if (!prefillService.isEmpty()) {
            int selectedIndex = options.indexOf(prefillService);
            if (selectedIndex >= 0) service.setSelection(selectedIndex);
            prefillService = "";
        } else {
            int draftIndex = formDraft.getInt("lead.serviceIndex", -1);
            if (draftIndex >= 0 && draftIndex < options.size()) service.setSelection(draftIndex);
        }
        name.setText(formDraft.getString("lead.name", ""));
        phone.setText(formDraft.getString("lead.phone", ""));
        details.setText(formDraft.getString("lead.details", ""));
        business.setText(formDraft.getString("lead.business", ""));
        materials.setText(formDraft.getString("lead.materials", ""));
        timeline.setText(formDraft.getString("lead.timeline", ""));
        LinearLayout.LayoutParams spinnerParams = bottom(11);
        spinnerParams.height = dp(52);
        service.setBackground(tint(WHITE, 12, Color.rgb(226, 216, 218)));
        service.setPadding(dp(8), 0, dp(8), 0);

        page.addView(fieldLabel("Имя")); page.addView(name, bottom(10));
        page.addView(fieldLabel("Телефон")); page.addView(phone, bottom(10));
        page.addView(fieldLabel("Формат или услуга")); page.addView(service, spinnerParams);
        page.addView(fieldLabel("О задаче")); page.addView(details, bottom(10));
        page.addView(fieldLabel("Сфера деятельности")); page.addView(business, bottom(10));
        page.addView(fieldLabel("Материалы")); page.addView(materials, bottom(10));
        page.addView(fieldLabel("Срок")); page.addView(timeline, bottom(12));
        CheckBox consent = new CheckBox(this);
        consent.setText("Согласен(на) на обработку данных, необходимых для ответа на заявку");
        consent.setTextColor(INK);
        consent.setTextSize(13);
        consent.setChecked(formDraft.getBoolean("lead.consent", false));
        formDraft.clear();
        page.addView(consent, bottom(7));
        TextView privacyLink = linkText("Прочитать информацию о данных и обращениях");
        privacyLink.setOnClickListener(view -> {
            formDraft.putString("lead.name", value(name));
            formDraft.putString("lead.phone", value(phone));
            formDraft.putString("lead.details", value(details));
            formDraft.putString("lead.business", value(business));
            formDraft.putString("lead.materials", value(materials));
            formDraft.putString("lead.timeline", value(timeline));
            formDraft.putInt("lead.serviceIndex", service.getSelectedItemPosition());
            formDraft.putBoolean("lead.consent", consent.isChecked());
            returnScreen = "lead";
            showScreen("privacy");
        });
        page.addView(privacyLink, bottom(14));
        Button submit = primaryButton("Отправить заявку", () -> submitLead(name, phone, service, details, business, materials, timeline, consent));
        page.addView(submit, bottom(14));
        page.addView(text("Если форма временно недоступна, попробуйте ещё раз позже. Заявка не сохраняется на устройстве для последующей автоотправки.", 12, MUTED, false));
    }

    private void submitLead(EditText name, EditText phone, Spinner service, EditText details,
                            EditText business, EditText materials, EditText timeline, CheckBox consent) {
        String enteredName = value(name);
        String enteredPhone = value(phone);
        String description = value(details);
        String digits = enteredPhone.replaceAll("\\D", "");
        if (enteredName.isEmpty() || enteredName.length() > 120) { name.setError("Укажите имя"); name.requestFocus(); return; }
        if (digits.length() < 10 || digits.length() > 15) { phone.setError("Проверьте номер телефона"); phone.requestFocus(); return; }
        if (description.length() < 3) { details.setError("Коротко опишите задачу"); details.requestFocus(); return; }
        if (!consent.isChecked()) { toast("Для отправки нужно согласие на обработку данных."); return; }
        String selected = String.valueOf(service.getSelectedItem());
        StringBuilder task = new StringBuilder();
        if (!"Пока не выбрал(а) формат".equals(selected)) task.append("Формат: ").append(selected).append("\n");
        task.append("Задача: ").append(description);
        appendTaskLine(task, "Сфера деятельности", value(business));
        appendTaskLine(task, "Материалы", value(materials));
        appendTaskLine(task, "Желаемый срок", value(timeline));
        if (task.length() > 1800) { toast("Сократите описание задачи до 1800 символов."); return; }
        JSONObject payload = new JSONObject();
        try {
            payload.put("name", enteredName);
            payload.put("phone", enteredPhone);
            payload.put("task", task.toString());
            payload.put("consent", true);
            payload.put("website", "");
        } catch (Exception impossible) { toast("Не удалось подготовить заявку."); return; }
        postForm("/api/public/leads", payload, "Заявка отправлена. Владелец свяжется с вами.", "Не удалось отправить заявку. Проверьте подключение и попробуйте ещё раз.");
    }

    private void renderReviewForm(LinearLayout page) {
        page.addView(sectionTitle("Оставить отзыв"), bottom(7));
        page.addView(text("Имя и текст попадут в закрытую очередь. Отзыв появится на сайте только после проверки и отдельного одобрения.", 14, MUTED, false), bottom(14));
        EditText name = field("Как подписать отзыв", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_WORDS, 120);
        EditText review = field("Ваш отзыв", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES | InputType.TYPE_TEXT_FLAG_MULTI_LINE, 2000);
        review.setMinLines(6);
        review.setGravity(Gravity.TOP | Gravity.START);
        page.addView(fieldLabel("Имя для подписи")); page.addView(name, bottom(12));
        page.addView(fieldLabel("Текст отзыва")); page.addView(review, bottom(12));
        name.setText(formDraft.getString("review.name", ""));
        review.setText(formDraft.getString("review.text", ""));
        CheckBox consent = new CheckBox(this);
        consent.setText("Это мой отзыв. Разрешаю опубликовать его под указанным именем после проверки.");
        consent.setTextColor(INK);
        consent.setTextSize(13);
        consent.setChecked(formDraft.getBoolean("review.consent", false));
        formDraft.clear();
        page.addView(consent, bottom(8));
        TextView privacyLink = linkText("Что происходит с отзывом и данными");
        privacyLink.setOnClickListener(view -> {
            formDraft.putString("review.name", value(name));
            formDraft.putString("review.text", value(review));
            formDraft.putBoolean("review.consent", consent.isChecked());
            returnScreen = "review-form";
            showScreen("privacy");
        });
        page.addView(privacyLink, bottom(14));
        page.addView(primaryButton("Отправить на проверку", () -> submitReview(name, review, consent)), bottom(14));
    }

    private void submitReview(EditText name, EditText review, CheckBox consent) {
        String displayName = value(name);
        String reviewText = value(review);
        if (displayName.isEmpty() || displayName.length() > 120) { name.setError("Укажите имя для подписи"); name.requestFocus(); return; }
        if (reviewText.length() < 10 || reviewText.length() > 2000) { review.setError("Отзыв должен содержать от 10 до 2000 символов"); review.requestFocus(); return; }
        if (!consent.isChecked()) { toast("Подтвердите авторство и согласие на публикацию после проверки."); return; }
        JSONObject payload = new JSONObject();
        try {
            payload.put("displayName", displayName);
            payload.put("reviewText", reviewText);
            payload.put("publicationConsent", true);
            payload.put("website", "");
        } catch (Exception impossible) { toast("Не удалось подготовить отзыв."); return; }
        postForm("/api/public/reviews", payload, "Отзыв отправлен на проверку. Спасибо!", "Не удалось отправить отзыв. Попробуйте ещё раз позже.");
    }

    private void postForm(String path, JSONObject payload, String successMessage, String errorMessage) {
        if (api == null) { toast("Адрес сайта не настроен."); return; }
        if (submittingForm) return;
        submittingForm = true;
        network.execute(() -> {
            boolean success = false;
            try {
                JSONObject response = api.post(path, payload);
                success = response.optBoolean("submitted", false);
            } catch (Exception ignored) {
                // Show a safe, friendly error without exposing server diagnostics.
            }
            final boolean submitted = success;
            mainHandler.post(() -> {
                if (destroyed) return;
                submittingForm = false;
                toast(submitted ? successMessage : errorMessage);
                if (submitted) {
                    formDraft.clear();
                    if ("/api/public/reviews".equals(path)) {
                        returnScreen = "reviews";
                    }
                    showScreen(returnScreen);
                }
            });
        });
    }

    private void renderPrivacy(LinearLayout page) {
        page.addView(sectionTitle("Информация об обращениях и данных"), bottom(8));
        page.addView(text("Ниже — сведения, которые запрашивают публичные формы сайта «Жизнь самурая», и то, как они используются.", 14, MUTED, false), bottom(14));
        privacyCard(page, "Кто отвечает за заявку", "Заявки принимает исполнитель сайта — Картышов Владимир Александрович, самозанятый (плательщик налога на профессиональный доход). Место деятельности: Московская область, г. Пушкино.");
        privacyCard(page, "Какие сведения поступают", "Для заявки: имя, телефон, описание задачи, выбранный формат и необязательные сведения о сфере деятельности, материалах и желаемом сроке. Для отзыва: имя для подписи, текст и отдельное согласие на публикацию после проверки.");
        privacyCard(page, "Зачем и где используются сведения", "Заявки сохраняются в закрытой рабочей зоне проекта, чтобы ответить и обсудить задачу, формат, стоимость и сроки. Если номер уже есть в рабочей зоне, обращение может добавиться к истории контакта. Отзывы попадают в закрытую очередь; согласие само по себе не публикует текст — требуется проверка владельцем.");
        privacyCard(page, "Срок хранения", "На публичной странице указано, что автоматическое удаление заявок не настроено, а сроки хранения и удаления обращений и отзывов ещё требуют определения до официального запуска сайта.");
        privacyCard(page, "Cookie и аналитика", "Публичные страницы сайта не используют cookie аналитики или рекламы. Данное приложение отправляет сведения только после явного нажатия кнопки отправки и не сохраняет заполненную форму для автоматической отправки позже.");
        privacyCard(page, "Вопросы по заявке", "По вопросам можно связаться по телефону, указанному на сайте. Политика и контактные сведения могут обновляться владельцем сайта.");
        page.addView(primaryButton("Вернуться", () -> showScreen(returnScreen)), top(8));
    }

    private void addPortfolioImage(LinearLayout parent, String imageUrl) {
        ImageView image = new ImageView(this);
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        image.setBackground(tint(Color.rgb(239, 230, 228), 14, Color.rgb(239, 230, 228)));
        LinearLayout.LayoutParams params = bottom(11);
        params.height = dp(190);
        parent.addView(image, params);
        if (api == null) return;
        network.execute(() -> {
            Bitmap bitmap = null;
            try { bitmap = api.getImage(imageUrl); } catch (Exception ignored) { }
            final Bitmap loaded = bitmap;
            mainHandler.post(() -> {
                if (!destroyed && loaded != null && image.getParent() != null) image.setImageBitmap(loaded);
            });
        });
    }

    private void addSummaryCard(LinearLayout page, String title, String subtitle, String target, String action) {
        LinearLayout box = card();
        box.addView(text(title, 17, INK, true), bottom(4));
        box.addView(text(subtitle, 13, MUTED, false), bottom(10));
        box.addView(linkText(action + "  ›"));
        box.setOnClickListener(view -> showScreen(target));
        page.addView(box, bottom(9));
    }

    private void addStep(LinearLayout page, String number, String title, String description) {
        LinearLayout box = card();
        TextView numberView = text(number, 12, ROSE, true);
        box.addView(numberView, bottom(4));
        box.addView(text(title, 16, INK, true), bottom(4));
        box.addView(text(description, 13, MUTED, false));
        page.addView(box, bottom(8));
    }

    private void addFaq(LinearLayout page, String question, String answer) {
        LinearLayout box = card();
        box.addView(text(question, 15, INK, true), bottom(5));
        box.addView(text(answer, 13, MUTED, false));
        page.addView(box, bottom(7));
    }

    private void privacyCard(LinearLayout page, String heading, String content) {
        LinearLayout box = card();
        box.addView(text(heading, 16, INK, true), bottom(6));
        box.addView(text(content, 13, MUTED, false));
        page.addView(box, bottom(9));
    }

    private void addEmptyState(LinearLayout page, String heading, String body) {
        LinearLayout box = card();
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.addView(text(heading, 17, INK, true), bottom(6));
        box.addView(text(body, 13, MUTED, false));
        page.addView(box, bottom(12));
        page.addView(primaryButton("Обновить данные", () -> refreshPublicData(true)));
    }

    private LinearLayout card() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setPadding(dp(15), dp(14), dp(15), dp(14));
        box.setBackground(tint(WHITE, 17, Color.rgb(239, 232, 230)));
        return box;
    }

    private Button primaryButton(String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextColor(WHITE);
        button.setTextSize(14);
        button.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        button.setAllCaps(false);
        button.setMinHeight(dp(48));
        button.setPadding(dp(14), dp(5), dp(14), dp(5));
        button.setBackground(tint(ROSE, 14, ROSE));
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private EditText field(String hint, int inputType, int maxLength) {
        EditText input = new EditText(this);
        input.setSingleLine(false);
        input.setTextSize(15);
        input.setTextColor(INK);
        input.setHintTextColor(Color.rgb(150, 139, 145));
        input.setHint(hint);
        input.setInputType(inputType);
        input.setPadding(dp(12), dp(11), dp(12), dp(11));
        input.setBackground(tint(WHITE, 12, Color.rgb(226, 216, 218)));
        input.setFilters(new InputFilter[]{new InputFilter.LengthFilter(maxLength)});
        return input;
    }

    private TextView fieldLabel(String value) {
        TextView label = text(value, 12, MUTED, true);
        label.setPadding(dp(2), 0, 0, dp(4));
        return label;
    }

    private TextView sectionTitle(String value) { return text(value, 25, INK, true); }

    private TextView linkText(String value) {
        TextView link = text(value, 14, ROSE, true);
        return link;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView view = new TextView(this);
        view.setText(value);
        view.setTextSize(size);
        view.setTextColor(color);
        if (bold) view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        view.setLineSpacing(dp(2), 1.0f);
        return view;
    }

    private GradientDrawable tint(int color, int radius, int strokeColor) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        if (strokeColor != color) drawable.setStroke(dp(1), strokeColor);
        return drawable;
    }

    private LinearLayout.LayoutParams bottom(int marginDp) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.bottomMargin = dp(marginDp);
        return params;
    }

    private LinearLayout.LayoutParams top(int marginDp) {
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(marginDp);
        return params;
    }

    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private String value(EditText input) { return input.getText().toString().trim(); }
    private void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_LONG).show(); }

    private String formatPrice(String rawKopecks) {
        try {
            long rubles = Math.round(Long.parseLong(rawKopecks) / 100.0);
            NumberFormat format = NumberFormat.getIntegerInstance(new Locale("ru", "RU"));
            return format.format(rubles) + " ₽";
        } catch (Exception ignored) { return "уточняется"; }
    }

    private String dateOnly(String value) {
        if (value == null) return "";
        String date = value.trim();
        return date.length() >= 10 ? date.substring(0, 10) : date;
    }

    private void appendTaskLine(StringBuilder task, String label, String value) {
        if (!value.isEmpty()) task.append("\n").append(label).append(": ").append(value);
    }

    @Override protected void onDestroy() {
        destroyed = true;
        network.shutdownNow();
        super.onDestroy();
    }
}
