import type { HomePickIssue, HomeSectionKey } from "@/domain/home-section";
import type { CopySet } from "@/lib/i18n/copy";

/**
 * The «Bosh sahifa» page (admin contract §2.21): one card per landing section, automatic or filled
 * by hand. Product, category and specialist names are content and stay as they are.
 */

interface SectionText {
  title: string;
  /** Where it is on the landing. */
  place: string;
  /** What the automatic rule shows. */
  rule: string;
}

const uz = {
  page: {
    eyebrow: "Saytning bosh sahifasi",
    title: "Bosh sahifa",
    lead: "Har bo‘lim avtomatik to‘ldiriladi. «Qo‘lda» tanlasangiz, saytda aynan siz tanlagan narsalar shu tartibda chiqadi. Saqlangan o‘zgarish saytda darhol ko‘rinadi.",
    open: "Saytda ko‘rish",
    slides: "Karusel slaydlari",
    spotlightNote:
      "E’lon qilingan karusel slaydlari bo‘lsa, saytda shu tanlov o‘rniga ular ko‘rsatiladi.",
  },
  sections: {
    spotlight: {
      title: "Asosiy karusel",
      place: "Sahifa tepasidagi katta karusel",
      rule: "Aksiyadagi, ko‘p sotilgan, kam qolgan va yangi mahsulotlardan navbat bilan; har soatda almashadi.",
    },
    new: {
      title: "Yangi kelganlar",
      place: "«Hozir nima olinmoqda» — birinchi tab",
      rule: "Katalogga eng so‘nggi qo‘shilgan mahsulotlar.",
    },
    promo: {
      title: "Aksiyada",
      place: "«Hozir nima olinmoqda» — ikkinchi tab",
      rule: "Aksiyadagi mahsulotlar, eng yangisidan.",
    },
    bestsellers: {
      title: "Ko‘p sotilgan",
      place: "«Hozir nima olinmoqda» — uchinchi tab",
      rule: "Har soatda hisoblanadigan eng ko‘p sotilganlar (kamida 4 ta bo‘lsa chiqadi).",
    },
    categories: {
      title: "Nimadan boshlaymiz?",
      place: "Kategoriyalar bo‘limi",
      rule: "Barcha faol kategoriyalar, Kategoriyalar sahifasidagi tartibda.",
    },
    specialists: {
      title: "Mutaxassisga yoziling",
      place: "Mutaxassislar bo‘limi",
      rule: "E’lon qilingan barcha mutaxassislar, Mutaxassislar sahifasidagi tartibda.",
    },
  } satisfies Record<HomeSectionKey, SectionText>,
  mode: {
    label: (title: string) => `«${title}» qanday to‘ldiriladi`,
    automatic: "Avtomatik",
    manual: "Qo‘lda",
  },
  badge: { automatic: "Avtomatik", manual: "Qo‘lda tanlangan" },
  automaticNow: "Hozir saytda",
  automaticEmpty: "Hozircha avtomatik tanlovda hech narsa yo‘q.",
  count: (count: number, limit: number) => `${count} / ${limit}`,
  listLabel: (title: string) => `«${title}» — tanlanganlar`,
  remove: (name: string) => `«${name}» — olib tashlash`,
  emptyManual: "Ro‘yxat bo‘sh. Quyidan qo‘shing yoki avtomatikka qaytaring.",
  full: (limit: number) => `Ko‘pi bilan ${limit} ta: qo‘shish uchun avval birini olib tashlang.`,
  add: {
    product: "Mahsulot qo‘shish",
    category: "Kategoriya qo‘shish",
    specialist: "Mutaxassis qo‘shish",
    choose: "Tanlang",
    noneLeft: "Qo‘shadigan boshqa element qolmadi.",
    already: "Bu ro‘yxatda bor.",
  },
  issue: {
    hidden: "Saytda ko‘rinmaydi",
    no_image: "Rasmi yo‘q",
    not_promo: "Aksiyada emas",
  } satisfies Record<HomePickIssue, string>,
  issueNote:
    "Belgilangan elementlar saytda o‘tkazib yuboriladi. Ularni olib tashlang yoki tuzating.",
  save: "Saqlash",
  saving: "Saqlanmoqda…",
  reset: "Bekor qilish",
  unchanged: "O‘zgarish yo‘q.",
  needsOne: "Kamida bitta element qo‘shing yoki «Avtomatik»ni tanlang.",
  toast: {
    saved: (title: string) => `«${title}» saqlandi`,
    automatic: (title: string) => `«${title}» avtomatik rejimga qaytdi`,
    failed: "Saqlanmadi",
  },
};

export const homeSectionsCopy = {
  uz,
  ru: {
    page: {
      eyebrow: "Главная страница сайта",
      title: "Главная страница",
      lead: "Каждый раздел заполняется автоматически. Выберите «Вручную» — и на сайте будет ровно то, что вы выбрали, в этом порядке. Сохранённое изменение сразу видно на сайте.",
      open: "Открыть на сайте",
      slides: "Слайды карусели",
      spotlightNote:
        "Если есть опубликованные слайды карусели, на сайте вместо этой подборки показываются они.",
    },
    sections: {
      spotlight: {
        title: "Главная карусель",
        place: "Большая карусель вверху страницы",
        rule: "По очереди из товаров по акции, хитов продаж, заканчивающихся и новинок; меняется каждый час.",
      },
      new: {
        title: "Новинки",
        place: "«Что покупают сейчас» — первая вкладка",
        rule: "Товары, добавленные в каталог последними.",
      },
      promo: {
        title: "По акции",
        place: "«Что покупают сейчас» — вторая вкладка",
        rule: "Товары по акции, начиная с новых.",
      },
      bestsellers: {
        title: "Хиты продаж",
        place: "«Что покупают сейчас» — третья вкладка",
        rule: "Самые продаваемые, пересчитываются каждый час (показываются, если их не меньше 4).",
      },
      categories: {
        title: "С чего начнём?",
        place: "Раздел категорий",
        rule: "Все активные категории в порядке страницы «Категории».",
      },
      specialists: {
        title: "Запишитесь к специалисту",
        place: "Раздел специалистов",
        rule: "Все опубликованные специалисты в порядке страницы «Специалисты».",
      },
    },
    mode: {
      label: (title: string) => `Как заполняется «${title}»`,
      automatic: "Автоматически",
      manual: "Вручную",
    },
    badge: { automatic: "Автоматически", manual: "Выбрано вручную" },
    automaticNow: "Сейчас на сайте",
    automaticEmpty: "В автоматическом выборе пока ничего нет.",
    count: (count: number, limit: number) => `${count} / ${limit}`,
    listLabel: (title: string) => `«${title}» — выбранное`,
    remove: (name: string) => `«${name}» — убрать`,
    emptyManual: "Список пуст. Добавьте ниже или верните автоматический режим.",
    full: (limit: number) => `Не больше ${limit}: чтобы добавить, сначала уберите один.`,
    add: {
      product: "Добавить товар",
      category: "Добавить категорию",
      specialist: "Добавить специалиста",
      choose: "Выберите",
      noneLeft: "Больше нечего добавить.",
      already: "Уже в списке.",
    },
    issue: {
      hidden: "Не виден на сайте",
      no_image: "Нет фото",
      not_promo: "Не по акции",
    },
    issueNote: "Отмеченные элементы сайт пропускает. Уберите или исправьте их.",
    save: "Сохранить",
    saving: "Сохранение…",
    reset: "Отменить",
    unchanged: "Изменений нет.",
    needsOne: "Добавьте хотя бы один элемент или выберите «Автоматически».",
    toast: {
      saved: (title: string) => `«${title}» сохранено`,
      automatic: (title: string) => `«${title}» снова заполняется автоматически`,
      failed: "Не сохранено",
    },
  },
  en: {
    page: {
      eyebrow: "The website's home page",
      title: "Home page",
      lead: "Every section fills itself. Choose «Manual» and the website shows exactly what you picked, in that order. A saved change shows on the website at once.",
      open: "View on the website",
      slides: "Carousel slides",
      spotlightNote:
        "When carousel slides are published, the website shows them instead of these picks.",
    },
    sections: {
      spotlight: {
        title: "Main carousel",
        place: "The large carousel at the top of the page",
        rule: "In turn from products on promo, bestsellers, low in stock and new ones; changes every hour.",
      },
      new: {
        title: "New arrivals",
        place: "«What people are buying» — first tab",
        rule: "The products added to the catalog most recently.",
      },
      promo: {
        title: "On promo",
        place: "«What people are buying» — second tab",
        rule: "Products on promo, newest first.",
      },
      bestsellers: {
        title: "Bestsellers",
        place: "«What people are buying» — third tab",
        rule: "The best sellers, recounted every hour (shown when there are at least 4).",
      },
      categories: {
        title: "Where do we start?",
        place: "The categories section",
        rule: "Every active category, in the Categories page's order.",
      },
      specialists: {
        title: "Book a specialist",
        place: "The specialists section",
        rule: "Every published specialist, in the Specialists page's order.",
      },
    },
    mode: {
      label: (title: string) => `How «${title}» is filled`,
      automatic: "Automatic",
      manual: "Manual",
    },
    badge: { automatic: "Automatic", manual: "Picked by hand" },
    automaticNow: "On the website now",
    automaticEmpty: "The automatic choice is empty for now.",
    count: (count: number, limit: number) => `${count} / ${limit}`,
    listLabel: (title: string) => `«${title}» — picked`,
    remove: (name: string) => `Remove «${name}»`,
    emptyManual: "The list is empty. Add below or go back to automatic.",
    full: (limit: number) => `At most ${limit}: remove one before adding.`,
    add: {
      product: "Add a product",
      category: "Add a category",
      specialist: "Add a specialist",
      choose: "Choose",
      noneLeft: "Nothing else to add.",
      already: "Already in the list.",
    },
    issue: {
      hidden: "Not on the website",
      no_image: "No photo",
      not_promo: "Not on promo",
    },
    issueNote: "The website skips the flagged items. Remove or fix them.",
    save: "Save",
    saving: "Saving…",
    reset: "Cancel",
    unchanged: "Nothing changed.",
    needsOne: "Add at least one item or choose «Automatic».",
    toast: {
      saved: (title: string) => `«${title}» saved`,
      automatic: (title: string) => `«${title}» is automatic again`,
      failed: "Not saved",
    },
  },
} satisfies CopySet<typeof uz>;

export type HomeSectionsCopy = (typeof homeSectionsCopy)["uz"];
