import type { CopySet } from "@/lib/i18n/copy";

/**
 * Messages of the customer CRM data layer (backend B5) in uz / ru / en: the tag and note schemas
 * shared by the dialogs and the Server Actions, the actions' own refusals and the mock backend's
 * answers (backend parity).
 */
const uz = {
  noteRequired: "Izoh matnini kiriting.",
  noteTooLong: (max: number) => `Izoh ${max} belgidan oshmasin.`,
  noteNotFound: "Izoh topilmadi.",
  customerNotFound: "Mijoz topilmadi.",
  tagNotFound: "Teg topilmadi.",
  tagNameUzRequired: "Teg nomini o‘zbek tilida kiriting (kamida 2 belgi).",
  maxChars: (max: number) => `${max} belgidan oshmasin.`,
  slugInvalid:
    "Kalit faqat kichik lotin harflari, raqamlar va chiziqchadan iborat bo‘lsin (2–40 belgi).",
  slugReserved: "Bu kalit band qilingan, boshqasini tanlang.",
  colorInvalid: "Rangni tanlang.",
  valueTaken: "Bu qiymat allaqachon mavjud.",
  tooManyTags: (max: number) => `Mijozga ko‘pi bilan ${max} ta teg biriktirish mumkin.`,
  checkFields: "Maydonlarni tekshiring.",
  listMismatch: "Ro‘yxat o‘zgargan. Sahifani yangilab, qayta urinib ko‘ring.",
  slugsRepeated: "Kalitlar takrorlanmasin.",
  permissionDenied: "Bu izohni o‘zgartirishga ruxsatingiz yo‘q.",
};

export type CustomerCrmDataCopy = typeof uz;

const ru: CustomerCrmDataCopy = {
  noteRequired: "Введите текст заметки.",
  noteTooLong: (max: number) => `Заметка не должна превышать ${max} символов.`,
  noteNotFound: "Заметка не найдена.",
  customerNotFound: "Клиент не найден.",
  tagNotFound: "Тег не найден.",
  tagNameUzRequired: "Введите название тега на узбекском (минимум 2 символа).",
  maxChars: (max: number) => `Не более ${max} символов.`,
  slugInvalid: "Ключ: строчные латинские буквы, цифры и дефис (2–40 символов).",
  slugReserved: "Этот ключ зарезервирован, выберите другой.",
  colorInvalid: "Выберите цвет.",
  valueTaken: "Такое значение уже есть.",
  tooManyTags: (max: number) => `Клиенту можно назначить не более ${max} тегов.`,
  checkFields: "Проверьте поля.",
  listMismatch: "Список изменился. Обновите страницу и повторите.",
  slugsRepeated: "Ключи не должны повторяться.",
  permissionDenied: "У вас нет прав изменять эту заметку.",
};

const en: CustomerCrmDataCopy = {
  noteRequired: "Enter the note text.",
  noteTooLong: (max: number) => `A note can be at most ${max} characters.`,
  noteNotFound: "Note not found.",
  customerNotFound: "Customer not found.",
  tagNotFound: "Tag not found.",
  tagNameUzRequired: "Enter the tag name in Uzbek (at least 2 characters).",
  maxChars: (max: number) => `At most ${max} characters.`,
  slugInvalid: "The key may hold lowercase Latin letters, digits and hyphens (2–40 characters).",
  slugReserved: "That key is reserved, choose another.",
  colorInvalid: "Choose a colour.",
  valueTaken: "That value already exists.",
  tooManyTags: (max: number) => `A customer can carry at most ${max} tags.`,
  checkFields: "Check the fields.",
  listMismatch: "The list has changed. Refresh the page and try again.",
  slugsRepeated: "Keys must not repeat.",
  permissionDenied: "You are not allowed to change this note.",
};

export const customerCrmDataCopy = { uz, ru, en } satisfies CopySet<typeof uz>;
