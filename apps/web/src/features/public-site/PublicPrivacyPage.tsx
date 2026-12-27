import { ArrowLeft, LockKeyhole, Phone } from "lucide-react"

import { BrandMark } from "@/components/BrandMark"
import { Button } from "@/components/ui/button"
import {
  preventPublicTextCopy,
  PublicBackToTop,
} from "@/features/public-site/PublicSiteUtilities"
import {
  publicPhoneDisplay,
  publicPhoneNumber,
} from "@/features/public-site/public-site.constants"

export const PublicPrivacyPage = () => (
  <main
    className="public-site public-privacy-page"
    onCopy={preventPublicTextCopy}
  >
    <header className="public-privacy-header">
      <a
        className="public-brand"
        href="/"
        aria-label="Жизнь самурая — на главную"
      >
        <BrandMark className="brand-symbol-small" />
        <span>
          <strong>Жизнь самурая</strong>
          <small>Создание сайтов</small>
        </span>
      </a>
      <Button asChild variant="outline" className="rounded-xl">
        <a href="/">
          <ArrowLeft data-icon="inline-start" />
          На главную
        </a>
      </Button>
    </header>

    <article className="public-privacy-content">
      <span className="public-privacy-draft">
        <LockKeyhole aria-hidden="true" />
        Черновик для проверки владельцем
      </span>
      <p className="public-eyebrow">ЗАЯВКА НА СОЗДАНИЕ САЙТА</p>
      <h1>Информация об обращениях и данных</h1>
      <p className="public-privacy-lead">
        Ниже описано, какие сведения запрашивает форма на сайте «Жизнь самурая»
        и как они используются. Информация об исполнителе указана; срок хранения
        и окончательный порядок удаления заявок ещё нужно определить до запуска.
      </p>

      <section
        className="public-privacy-card"
        aria-labelledby="privacy-operator"
      >
        <h2 id="privacy-operator">Кто отвечает за заявку</h2>
        <p>
          Заявки принимает исполнитель сайта — Картышов Владимир Александрович,
          самозанятый (плательщик налога на профессиональный доход).
        </p>
        <p>Место деятельности: Московская область, г. Пушкино.</p>
      </section>

      <section className="public-privacy-card" aria-labelledby="privacy-data">
        <h2 id="privacy-data">Какие сведения поступают</h2>
        <ul>
          <li>имя и номер телефона;</li>
          <li>
            описание задачи, выбранный формат и необязательные сведения о сфере
            деятельности, готовности материалов и желаемом сроке;
          </li>
          <li>
            источник перехода — ВКонтакте или MAX, если вы открыли страницу по
            специальной ссылке с соответствующей меткой.
          </li>
        </ul>
        <p>
          Специальная метка содержит только название площадки и прикрепляется к
          заявке, чтобы владелец мог понять, откуда пришло обращение.
        </p>
      </section>

      <section
        className="public-privacy-card"
        aria-labelledby="privacy-purpose"
      >
        <h2 id="privacy-purpose">Зачем и где используются сведения</h2>
        <p>
          Данные сохраняются в закрытой рабочей зоне проекта, чтобы ответить на
          заявку, обсудить задачу, подходящий формат, стоимость и сроки. Если
          номер уже есть в рабочей зоне, новое обращение добавляется в историю
          этого контакта.
        </p>
        <p>
          Сейчас для записей не настроено автоматическое удаление после ответа.
          Владелец должен определить и указать срок хранения и порядок удаления
          до официального запуска сайта.
        </p>
      </section>

      <section
        className="public-privacy-card"
        id="cookies"
        aria-labelledby="privacy-cookies"
      >
        <h2 id="privacy-cookies">Cookie-файлы и настройки браузера</h2>
        <p>
          В закрытой рабочей зоне используются технические cookie: служебная
          cookie поддерживает вход администратора, а настройка меню запоминает
          его состояние. Это не рекламные технологии и они не предназначены для
          отслеживания посетителей.
        </p>
        <p>
          Закрытие уведомления о cookie запоминается в локальном хранилище этого
          браузера — это не cookie-файл. Сейчас аналитические и рекламные cookie
          на сайте не используются.
        </p>
      </section>

      <section
        className="public-privacy-card"
        aria-labelledby="privacy-contact"
      >
        <h2 id="privacy-contact">Вопросы по заявке</h2>
        <p>Можно связаться по телефону, указанному на сайте:</p>
        <a className="public-privacy-phone" href={`tel:${publicPhoneNumber}`}>
          <Phone aria-hidden="true" />
          {publicPhoneDisplay}
        </a>
      </section>

      <aside className="public-privacy-reminder">
        Перед размещением сайта в рекламе нужно определить срок хранения и
        порядок удаления заявок, затем проверить и утвердить этот текст как
        окончательный.
      </aside>
    </article>
    <PublicBackToTop />
  </main>
)
