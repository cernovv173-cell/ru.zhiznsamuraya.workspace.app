package ru.zhiznsamuraya.workspace.app;

import android.graphics.Color;

final class ThemePalette {
    static final String QUIET_WORKSHOP = "quiet_workshop";
    static final String CINNABAR = "cinnabar";
    static final String NIGHT_DOJO = "night_dojo";

    final String id;
    final String name;
    final int background;
    final int card;
    final int raised;
    final int selected;
    final int text;
    final int muted;
    final int accent;
    final int danger;
    final int border;
    final int swatchOne;
    final int swatchTwo;
    final int swatchThree;
    final boolean lightSystemBars;

    private ThemePalette(
        String id,
        String name,
        String background,
        String card,
        String raised,
        String selected,
        String text,
        String muted,
        String accent,
        String danger,
        String border,
        String swatchOne,
        String swatchTwo,
        String swatchThree,
        boolean lightSystemBars
    ) {
        this.id = id;
        this.name = name;
        this.background = Color.parseColor(background);
        this.card = Color.parseColor(card);
        this.raised = Color.parseColor(raised);
        this.selected = Color.parseColor(selected);
        this.text = Color.parseColor(text);
        this.muted = Color.parseColor(muted);
        this.accent = Color.parseColor(accent);
        this.danger = Color.parseColor(danger);
        this.border = Color.parseColor(border);
        this.swatchOne = Color.parseColor(swatchOne);
        this.swatchTwo = Color.parseColor(swatchTwo);
        this.swatchThree = Color.parseColor(swatchThree);
        this.lightSystemBars = lightSystemBars;
    }

    static ThemePalette fromId(String id) {
        if (CINNABAR.equals(id)) {
            return new ThemePalette(
                CINNABAR,
                "Киноварь",
                "#F4EEE4",
                "#EAE1D5",
                "#DED2C4",
                "#F4DDD3",
                "#302B28",
                "#6F6259",
                "#B33F35",
                "#A52E32",
                "#D2C5B7",
                "#F4EEE4",
                "#B33F35",
                "#C39242",
                true
            );
        }
        if (QUIET_WORKSHOP.equals(id)) {
            return new ThemePalette(
                QUIET_WORKSHOP,
                "Тихая мастерская",
                "#FAF5EB",
                "#F0E8DC",
                "#E6DCCE",
                "#E8DCE5",
                "#352F35",
                "#706772",
                "#8F3F61",
                "#A23B43",
                "#D8CEC3",
                "#FAF5EB",
                "#8F3F61",
                "#B58945",
                true
            );
        }
        return new ThemePalette(
            NIGHT_DOJO,
            "Ночной додзё",
            "#15191E",
            "#202A34",
            "#28333E",
            "#442B2C",
            "#F3EEE2",
            "#B8B1A7",
            "#BC453B",
            "#F17A72",
            "#38434D",
            "#15191E",
            "#BC453B",
            "#D4A64E",
            false
        );
    }

    static String[] ids() {
        return new String[] {QUIET_WORKSHOP, CINNABAR, NIGHT_DOJO};
    }
}
