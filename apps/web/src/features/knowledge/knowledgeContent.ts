import type { LucideIcon } from "lucide-react"
import {
  Banknote,
  BriefcaseBusiness,
  ClipboardCheck,
  ContactRound,
  Globe2,
} from "lucide-react"

export type KnowledgeCategory = "all" | "projects" | "sites" | "money"

export type KnowledgeArticle = {
  id: string
  category: Exclude<KnowledgeCategory, "all">
  categoryLabel: string
  title: string
  summary: string
  points: string[]
  icon: LucideIcon
  iconTone: "red" | "sand" | "green" | "blue"
}

export const knowledgeCategories: {
  value: KnowledgeCategory
  label: string
}[] = [
  { value: "all", label: "Все темы" },
  { value: "projects", label: "Проекты и клиенты" },
  { value: "sites", label: "Сайты" },
  { value: "money", label: "Деньги" },
]

export const knowledgeArticles: KnowledgeArticle[] = [
  {
    id: "project-plan",
    category: "projects",
    categoryLabel: "Проекты и клиенты",
    title: "Карточка проекта — рабочая договорённость",
    summary:
      "Пусть из карточки сразу понятно, что делаем и какой шаг следующий.",
    points: [
      "Запишите согласованный объём, стоимость проекта и срок. Стоимость заказа — не сумма уже полученных оплат.",
      "Зафиксируйте ближайшее действие и дату: например, «получить тексты» или «согласовать макет».",
      "После разговора обновите заметку и следующий шаг, чтобы план не устаревал.",
    ],
    icon: BriefcaseBusiness,
    iconTone: "red",
  },
  {
    id: "client-follow-up",
    category: "projects",
    categoryLabel: "Проекты и клиенты",
    title: "Контакт — это не просто номер телефона",
    summary:
      "Сохраните контекст разговора, чтобы следующий звонок был предметным.",
    points: [
      "Укажите ФИО и телефон человека, с которым нужно связаться по проекту.",
      "Перед звонком сформулируйте в комментарии один конкретный вопрос или решение, которое нужно получить.",
      "После разговора запишите итог и назначьте следующее действие, если вопрос ещё не закрыт.",
    ],
    icon: ContactRound,
    iconTone: "sand",
  },
  {
    id: "site-handoff",
    category: "sites",
    categoryLabel: "Сайты",
    title: "Согласуйте основу до сборки страниц",
    summary:
      "Раннее согласование структуры обычно дешевле, чем переделка готового сайта.",
    points: [
      "Согласуйте список страниц, основные темы и путь посетителя по сайту.",
      "Отдельно утвердите структуру и дизайн, затем подготовьте тексты и метаданные.",
      "Если объём меняется, зафиксируйте новую договорённость, срок и следующий шаг в проекте.",
    ],
    icon: ClipboardCheck,
    iconTone: "blue",
  },
  {
    id: "site-review",
    category: "sites",
    categoryLabel: "Сайты",
    title: "Перед сдачей проверьте сайт глазами клиента",
    summary:
      "Проверяйте не только главную страницу, а весь путь от входа до отправки формы.",
    points: [
      "Пройдите ключевые страницы и ссылки; проверьте, что заголовки, тексты и контакты согласованы.",
      "Откройте сайт на телефоне и компьютере, заполните формы и убедитесь, что видно понятное подтверждение отправки.",
      "Проверьте домен и HTTPS/SSL, затем покажите результат клиенту и зафиксируйте его замечания.",
    ],
    icon: Globe2,
    iconTone: "green",
  },
  {
    id: "project-money",
    category: "money",
    categoryLabel: "Деньги",
    title: "Отделяйте цену проекта от фактических оплат",
    summary:
      "Ожидаемая сумма и деньги, которые уже поступили, отвечают на разные вопросы.",
    points: [
      "Стоимость проекта — договорённая сумма за работу; поступления учитывайте отдельными платежами.",
      "Остаток считайте по записанным оплатам. Плановые продления и будущие платежи — ориентир, а не гарантия поступления.",
      "Плановая прибыль по проекту не равна чистому доходу: в такой оценке могут не учитываться налоги и ваше рабочее время.",
    ],
    icon: Banknote,
    iconTone: "green",
  },
]
