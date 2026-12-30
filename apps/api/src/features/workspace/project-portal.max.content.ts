export type MaxCallbackButton = {
  readonly type: "callback";
  readonly text: string;
  readonly payload: string;
};

type MaxLinkButton = {
  readonly type: "link";
  readonly text: string;
  readonly url: string;
};

type MaxButton = MaxCallbackButton | MaxLinkButton;

export type MaxMessage = {
  readonly text: string;
  readonly attachments?: ReadonlyArray<{
    readonly type: "inline_keyboard";
    readonly payload: {
      readonly buttons: ReadonlyArray<ReadonlyArray<MaxButton>>;
    };
  }>;
};

const callback = (text: string, payload: string): MaxCallbackButton => ({
  type: "callback",
  text,
  payload,
});

const siteLink = (publicUrl: string | undefined) => {
  if (!publicUrl) return null;
  try {
    const url = new URL("/request", publicUrl);
    url.searchParams.set("utm_source", "max");
    return url.toString();
  } catch {
    return null;
  }
};

const keyboard = (rows: ReadonlyArray<ReadonlyArray<MaxButton>>) => [
  { type: "inline_keyboard" as const, payload: { buttons: rows } },
];

const faqItems = [
  {
    id: "price",
    question: "Почему цена указана «от»?",
    answer:
      "Это стартовый ориентир из прайса. Итог зависит от числа страниц, объёма материалов и согласованного состава работ — всё это уточним до начала.",
  },
  {
    id: "materials",
    question: "Что нужно подготовить?",
    answer:
      "Если уже есть тексты, фотографии, логотип и контакты — подготовьте их. Если чего-то пока нет, просто расскажите об идее: сначала определим, какие материалы понадобятся.",
  },
  {
    id: "timing",
    question: "Сколько занимает работа?",
    answer:
      "В карточках услуг указан примерный срок в рабочих днях. Точный срок подтвердим после того, как согласуем объём страниц и исходные материалы.",
  },
  {
    id: "domain",
    question: "На кого регистрируется домен?",
    answer:
      "Если проекту нужен домен, он регистрируется только на имя собственника будущего сайта, а не на исполнителя.",
  },
  {
    id: "edits",
    question: "Как согласуются правки и передача сайта?",
    answer:
      "До старта отдельно договоримся о порядке и объёме правок, а также о том, какие файлы и доступы входят в передачу. Эти условия фиксируются вместе с составом работ, ценой и сроком.",
  },
  {
    id: "expenses",
    question: "Будут ли дополнительные расходы?",
    answer:
      "Домен, хостинг, платные сервисы и дальнейшее сопровождение могут оплачиваться отдельно. Если для выбранного решения они понадобятся, их стоимость и условия обсудим заранее — до подключения и начала работ.",
  },
  {
    id: "support",
    question: "Нужно ли платить за поддержку сайта?",
    answer:
      "Постоянная поддержка не добавляется автоматически. Если она вам нужна, отдельно согласуем её состав, сроки и стоимость; домен, хостинг и сторонние сервисы оплачиваются по условиям их поставщиков.",
  },
  {
    id: "format",
    question: "Можно обратиться без выбора формата?",
    answer:
      "Да. Оставьте заявку на сайте или позвоните — обсудим задачу и подходящий вариант.",
  },
] as const;

export const buildMaxMainMenu = (
  publicUrl: string | undefined,
  paired: boolean,
  intro?: string,
): MaxMessage => {
  const requestUrl = siteLink(publicUrl);
  const rows: MaxButton[][] = [
    [
      callback("Частые вопросы", "faq"),
      callback("Запросить ссылку", "request_link"),
    ],
  ];
  if (requestUrl) {
    rows.push([
      { type: "link", text: "Создать новый проект", url: requestUrl },
    ]);
  }

  return {
    text: [
      intro,
      paired
        ? "Меню проекта: выберите нужное действие."
        : "Здесь можно найти ответы или оставить заявку на новый проект. Для доступа к текущему проекту попросите администратора прислать одноразовое приглашение.",
    ]
      .filter(Boolean)
      .join("\n\n"),
    attachments: keyboard(rows),
  };
};

export const buildMaxFaqMenu = (): MaxMessage => ({
  text: "Частые вопросы о создании и сопровождении сайта. Выберите вопрос:",
  attachments: keyboard([
    ...faqItems.map((item) => [callback(item.question, `faq:${item.id}`)]),
    [callback("Главное меню", "menu")],
  ]),
});

export const buildMaxFaqAnswer = (id: string): MaxMessage | null => {
  const item = faqItems.find((faq) => faq.id === id);
  if (!item) return null;
  return {
    text: `${item.question}\n\n${item.answer}`,
    attachments: keyboard([
      [callback("Другие вопросы", "faq"), callback("Главное меню", "menu")],
    ]),
  };
};

export const buildMaxProjectChoices = (
  projects: ReadonlyArray<{ readonly id: string; readonly title: string }>,
  publicUrl: string | undefined,
): MaxMessage => {
  const rows: MaxButton[][] = projects.map((project) => [
    callback(
      project.title.length > 40
        ? `${project.title.slice(0, 37)}…`
        : project.title,
      `request_project:${project.id}`,
    ),
  ]);
  rows.push([callback("Главное меню", "menu")]);
  return {
    text:
      projects.length > 0
        ? "По какому проекту нужна новая временная ссылка?"
        : "В связанных проектах пока нет записей. Чтобы начать новый проект, оставьте заявку на сайте.",
    attachments: keyboard(
      projects.length > 0
        ? rows
        : [
            ...(siteLink(publicUrl)
              ? [
                  [
                    {
                      type: "link" as const,
                      text: "Создать новый проект",
                      url: siteLink(publicUrl)!,
                    },
                  ],
                ]
              : []),
            [callback("Главное меню", "menu")],
          ],
    ),
  };
};

export const buildMaxUnlinkedMessage = (
  publicUrl: string | undefined,
): MaxMessage => {
  const mainMenu = buildMaxMainMenu(publicUrl, false);
  return {
    ...mainMenu,
    text: "Чтобы запросить новую ссылку на проект, сначала попросите администратора прислать одноразовое приглашение для привязки MAX.",
  };
};
