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
                "#F1EBDD",
                "#E7DDCC",
                "#D9CDBA",
                "#EFD8CE",
                "#292820",
                "#6E6A5F",
                "#A63E31",
                "#A8332D",
                "#CBC1B1",
                "#F1EBDD",
                "#A63E31",
                "#C5A15A",
                true
            );
        }
        if (QUIET_WORKSHOP.equals(id)) {
            return new ThemePalette(
                QUIET_WORKSHOP,
                "Тихая мастерская",
                "#E8E7DF",
                "#F1F0E8",
                "#DFDDD2",
                "#E6DCCB",
                "#292A26",
                "#67675E",
                "#8E3D32",
                "#9B3531",
                "#CCC9BE",
                "#E8E7DF",
                "#8E3D32",
                "#B99B62",
                true
            );
        }
        return new ThemePalette(
            NIGHT_DOJO,
            "Ночной додзё",
            "#171916",
            "#20231F",
            "#292C26",
            "#382923",
            "#F0EADD",
            "#AAA598",
            "#B5483D",
            "#E37868",
            "#3A3D35",
            "#171916",
            "#B5483D",
            "#C5A15A",
            false
        );
    }

    static String[] ids() {
        return new String[] {QUIET_WORKSHOP, CINNABAR, NIGHT_DOJO};
    }
}
