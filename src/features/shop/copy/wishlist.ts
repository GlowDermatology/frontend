import type { CopySet, Widen } from "./widen";

/** Saved products: the heart's messages, the «Saqlanganlar» page and the header link. */
const uz = {
  title: "Saqlanganlar",
  lead: "Keyin ko‘rish uchun saqlagan mahsulotlaringiz.",
  metaDescription: "Saqlangan mahsulotlar ro‘yxati.",
  count: (count: number) => `${count} ta mahsulot`,
  empty: {
    title: "Hali hech narsa saqlanmagan",
    body: "Mahsulot kartochkasidagi yurakchani bosing — u shu yerda paydo bo‘ladi.",
    cta: "Katalogga o‘tish",
  },
  listLabel: "Saqlangan mahsulotlar",
  remove: "Olib tashlash",
  removeLabel: (name: string) => `${name}: saqlanganlardan olib tashlash`,
  removed: (name: string) => `${name} saqlanganlardan olib tashlandi`,
  heart: {
    saveLabel: (name: string) => `${name}: saqlash`,
  },
  errors: {
    full: (limit: number) => `Saqlanganlarda ko‘pi bilan ${limit} ta mahsulot bo‘lishi mumkin.`,
    notFound: "Bu mahsulot endi mavjud emas.",
    generic: "Saqlab bo‘lmadi. Qayta urinib ko‘ring.",
    loadPage: "Saqlanganlarni yuklab bo‘lmadi. Sahifani yangilang.",
  },
  header: {
    link: "Saqlanganlar",
    linkWith: (count: number) => `Saqlanganlar, ${count} ta mahsulot`,
  },
};

type Copy = Widen<typeof uz>;

const ru: Copy = {
  title: "Избранное",
  lead: "Товары, которые вы сохранили, чтобы вернуться к ним позже.",
  metaDescription: "Список сохранённых товаров.",
  count: (count) => `Товаров: ${count}`,
  empty: {
    title: "Пока ничего не сохранено",
    body: "Нажмите на сердечко в карточке товара — он появится здесь.",
    cta: "Перейти в каталог",
  },
  listLabel: "Сохранённые товары",
  remove: "Убрать",
  removeLabel: (name) => `${name}: убрать из избранного`,
  removed: (name) => `${name} убран из избранного`,
  heart: {
    saveLabel: (name) => `${name}: сохранить`,
  },
  errors: {
    full: (limit) => `В избранном может быть не больше ${limit} товаров.`,
    notFound: "Этого товара больше нет в продаже.",
    generic: "Не удалось сохранить. Попробуйте ещё раз.",
    loadPage: "Не удалось загрузить избранное. Обновите страницу.",
  },
  header: {
    link: "Избранное",
    linkWith: (count) => `Избранное, товаров: ${count}`,
  },
};

const en: Copy = {
  title: "Saved",
  lead: "Products you saved to come back to later.",
  metaDescription: "Your saved products.",
  count: (count) => (count === 1 ? "1 product" : `${count} products`),
  empty: {
    title: "Nothing saved yet",
    body: "Tap the heart on a product and it will appear here.",
    cta: "Browse the catalog",
  },
  listLabel: "Saved products",
  remove: "Remove",
  removeLabel: (name) => `${name}: remove from saved`,
  removed: (name) => `${name} removed from saved`,
  heart: {
    saveLabel: (name) => `${name}: save`,
  },
  errors: {
    full: (limit) => `You can save up to ${limit} products.`,
    notFound: "This product is no longer available.",
    generic: "Could not save. Please try again.",
    loadPage: "Could not load your saved products. Please refresh the page.",
  },
  header: {
    link: "Saved",
    linkWith: (count) => `Saved, ${count} products`,
  },
};

export const wishlistCopy = { uz, ru, en } satisfies CopySet<typeof uz>;
export type WishlistCopy = Copy;
