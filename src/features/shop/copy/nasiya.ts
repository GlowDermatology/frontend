import type { CopySet, Widen } from "./widen";

/**
 * Uzum Nasiya (installments): the checkout option, the plan picker, the
 * refusals and the "being reviewed" return page. Amounts are formatted by
 * the caller (`ordersCopy[locale].money`).
 */
const uz = {
  /** The checkout option: "Uzum Nasiya — muddatli to‘lov". */
  title: "Uzum Nasiya — muddatli to‘lov",
  hint: "Oyma-oy bo‘lib to‘lang: har oy kichik to‘lov",
  placeOrder: "Buyurtma berish va rejani tanlash",
  statusCode: (status: number) => `Uzum Nasiya holat kodi: ${status}`,
  eligibility: {
    loading: "Uzum Nasiya limitingiz tekshirilmoqda…",
    ready:
      "Siz Uzum Nasiya orqali bo‘lib to‘lay olasiz. Keyingi qadamda to‘lov rejasini tanlaysiz.",
    limit: (amount: string) => `Mavjud limit: ${amount}`,
    overLimit: (total: string, limit: string) =>
      `Buyurtma summasi (${total}) Uzum Nasiya limitingizdan (${limit}) oshib ketdi. Savatdagi tarkibni kamaytiring yoki boshqa to‘lov usulini tanlang.`,
    registrationTitle: "Avval Uzum Nasiya’da ro‘yxatdan o‘ting",
    registrationBody:
      "Bo‘lib to‘lash uchun Uzum Nasiya’da ro‘yxatdan o‘tishni yakunlash kerak. Bu bir necha soat olishi mumkin. Tugatgach, shu yerga qaytib, qayta tekshiring.",
    reviewTitle: "Uzum Nasiya arizangizni ko‘rib chiqmoqda",
    reviewBody:
      "Ro‘yxatdan o‘tish arizangiz yuborilgan, Uzum Nasiya uni ko‘rib chiqmoqda. Bu bir necha soat olishi mumkin. Natija chiqqach, qayta tekshiring yoki boshqa to‘lov usulini tanlang.",
    noLink:
      "Ro‘yxatdan o‘tish havolasi hozir mavjud emas. Qayta tekshirib ko‘ring yoki boshqa to‘lov usulini tanlang.",
    register: "Uzum Nasiya’da ro‘yxatdan o‘tish",
    recheck: "Yakunladim — qayta tekshirish",
    refusedTitle: "Uzum Nasiya hozir bo‘lib to‘lashni taklif qila olmaydi",
    refused: {
      blacklisted:
        "Hisobingiz muddati o‘tgan to‘lovlar sababli qora ro‘yxatga tushgan. Uzum Nasiya qo‘llab-quvvatlash xizmatiga murojaat qiling.",
      blocked:
        "Uzum Nasiya hisobingiz bloklangan. Uzum Nasiya qo‘llab-quvvatlash xizmatiga murojaat qiling.",
      debt: "Uzum Nasiya bo‘yicha to‘lanmagan qarzingiz bor. Qarzni to‘lagach, qayta urinib ko‘ring.",
      call_centre:
        "Uzum Nasiya sizdan kol-markazga qo‘ng‘iroq qilishni so‘ramoqda. Qo‘ng‘iroqdan so‘ng qayta urinib ko‘ring.",
      overdue:
        "Uzum Nasiya hisobingizda muddati o‘tgan to‘lov bor. To‘lovni amalga oshirgach, qayta urinib ko‘ring.",
      unknown: "Uzum Nasiya sizga hozir bo‘lib to‘lashni taklif qila olmaydi.",
    },
    chooseOther: "Boshqa to‘lov usulini tanlang.",
    phoneTitle: "Telefon raqamini qo‘shing",
    phoneBody:
      "Uzum Nasiya sizni telefon raqamingiz bo‘yicha tekshiradi. Profilingizga telefon raqamini qo‘shing.",
    addPhone: "Telefon raqamini qo‘shish",
    unavailableTitle: "Uzum Nasiya hozir javob bermayapti",
    errorTitle: "Uzum Nasiya limitini tekshirib bo‘lmadi",
    retry: "Qayta urinish",
    /** The reason under the disabled order button. */
    blocked: {
      loading: "Uzum Nasiya limiti tekshirilmoqda…",
      needs_registration: "Buyurtma berish uchun Uzum Nasiya’da ro‘yxatdan o‘ting.",
      refused: "Uzum Nasiya bu buyurtmaga mos emas — boshqa to‘lov usulini tanlang.",
      phone_required: "Buyurtma berish uchun telefon raqamini qo‘shing.",
      unavailable: "Uzum Nasiya javob bermayapti — qayta urinib ko‘ring.",
      error: "Uzum Nasiya limiti tekshirilmadi — qayta urinib ko‘ring.",
      over_limit: "Buyurtma summasi Uzum Nasiya limitidan oshadi.",
    },
  },
  plans: {
    title: "To‘lov rejasini tanlang",
    lead: (amount: string) =>
      `Buyurtma summasi ${amount}. Reja bo‘yicha oylik to‘lovlar Uzum Nasiya tomonidan olinadi.`,
    loading: "To‘lov rejalari hisoblanmoqda…",
    groupLabel: "Muddatli to‘lov rejalari",
    months: (count: number) => `${count} oy`,
    perMonth: "Oyiga",
    total: "Jami to‘lov",
    deposit: "Birinchi to‘lov",
    firstPayment: "Birinchi to‘lov sanasi",
    unavailable: "Mavjud emas",
    empty: "Hozir bu buyurtma uchun muddatli to‘lov rejasi mavjud emas.",
    choose: "Davom etish uchun rejani tanlang.",
    confirm: "Rejani tasdiqlash va shartnomani imzolash",
    confirming: "Shartnoma ochilmoqda…",
    back: "Boshqa to‘lov usulini tanlash",
    signHint:
      "Shartnomani Uzum Nasiya sahifasida imzolaysiz. Imzolash muddati cheklangan — sahifani ochib, darhol imzolang.",
    retry: "Qayta urinish",
    errorTitle: "To‘lov rejalarini olib bo‘lmadi",
  },
  /** Failures of `tariffs` and `pay`, by API code. */
  errors: {
    nasiya_registration_required: "Bo‘lib to‘lash uchun avval Uzum Nasiya’da ro‘yxatdan o‘ting.",
    nasiya_refused:
      "Uzum Nasiya hozir sizga bo‘lib to‘lashni taklif qila olmaydi. Boshqa to‘lov usulini tanlang.",
    nasiya_tariff_unavailable:
      "Tanlangan bo‘lib to‘lash rejasi mavjud emas. Boshqa rejani tanlang.",
    order_expired:
      "Buyurtmani band qilish muddati tugayapti, shartnomani imzolashga vaqt yetmaydi. Buyurtmani qaytadan rasmiylashtiring.",
    payment_in_progress:
      "Bu buyurtma bo‘yicha to‘lov allaqachon jarayonda. Sahifani yangilang — holat avtomatik ko‘rinadi.",
    provider_unavailable:
      "Uzum Nasiya hozir javob bermayapti. Birozdan so‘ng qayta urinib ko‘ring.",
    not_payable: "Bu buyurtmani endi to‘lab bo‘lmaydi.",
    already_paid: "Bu buyurtma allaqachon to‘langan.",
  },
  payment: {
    reviewTitle: "Uzum Nasiya shartnomangizni ko‘rib chiqmoqda",
    reviewBody:
      "Shartnoma imzolandi, Uzum Nasiya uni tekshirmoqda. Bu bir necha soat olishi mumkin — sahifani yopishingiz mumkin. Buyurtma holati tasdiqlangach avtomatik yangilanadi va sizga xabar beramiz.",
  },
};

type Copy = Widen<typeof uz>;

const ru: Copy = {
  title: "Uzum Nasiya — рассрочка",
  hint: "Платите по частям: небольшой платёж каждый месяц",
  placeOrder: "Оформить заказ и выбрать план",
  statusCode: (status) => `Код статуса Uzum Nasiya: ${status}`,
  eligibility: {
    loading: "Проверяем ваш лимит в Uzum Nasiya…",
    ready:
      "Вы можете оплатить в рассрочку через Uzum Nasiya. План выплат выберете на следующем шаге.",
    limit: (amount) => `Доступный лимит: ${amount}`,
    overLimit: (total, limit) =>
      `Сумма заказа (${total}) превышает ваш лимит Uzum Nasiya (${limit}). Уберите часть товаров из корзины или выберите другой способ оплаты.`,
    registrationTitle: "Сначала зарегистрируйтесь в Uzum Nasiya",
    registrationBody:
      "Чтобы оплатить в рассрочку, нужно завершить регистрацию в Uzum Nasiya. Это может занять несколько часов. Закончив, вернитесь сюда и проверьте снова.",
    reviewTitle: "Uzum Nasiya рассматривает вашу заявку",
    reviewBody:
      "Заявка на регистрацию отправлена, Uzum Nasiya её рассматривает. Это может занять несколько часов. Когда решение будет готово, проверьте снова или выберите другой способ оплаты.",
    noLink:
      "Ссылка на регистрацию сейчас недоступна. Проверьте снова или выберите другой способ оплаты.",
    register: "Зарегистрироваться в Uzum Nasiya",
    recheck: "Я закончил(а) — проверить снова",
    refusedTitle: "Uzum Nasiya сейчас не может предложить рассрочку",
    refused: {
      blacklisted:
        "Ваш аккаунт попал в чёрный список из-за просроченных платежей. Обратитесь в поддержку Uzum Nasiya.",
      blocked: "Ваш аккаунт Uzum Nasiya заблокирован. Обратитесь в поддержку Uzum Nasiya.",
      debt: "У вас есть неоплаченная задолженность в Uzum Nasiya. Погасите её и попробуйте снова.",
      call_centre: "Uzum Nasiya просит вас позвонить в колл-центр. После звонка попробуйте снова.",
      overdue:
        "В вашем аккаунте Uzum Nasiya есть просроченный платёж. Погасите его и попробуйте снова.",
      unknown: "Uzum Nasiya сейчас не может предложить вам рассрочку.",
    },
    chooseOther: "Выберите другой способ оплаты.",
    phoneTitle: "Добавьте номер телефона",
    phoneBody: "Uzum Nasiya проверяет вас по номеру телефона. Добавьте номер телефона в профиль.",
    addPhone: "Добавить номер телефона",
    unavailableTitle: "Uzum Nasiya сейчас не отвечает",
    errorTitle: "Не удалось проверить лимит Uzum Nasiya",
    retry: "Повторить",
    blocked: {
      loading: "Проверяем лимит Uzum Nasiya…",
      needs_registration: "Чтобы оформить заказ, зарегистрируйтесь в Uzum Nasiya.",
      refused: "Uzum Nasiya не подходит для этого заказа — выберите другой способ оплаты.",
      phone_required: "Чтобы оформить заказ, добавьте номер телефона.",
      unavailable: "Uzum Nasiya не отвечает — попробуйте ещё раз.",
      error: "Лимит Uzum Nasiya не проверен — попробуйте ещё раз.",
      over_limit: "Сумма заказа превышает лимит Uzum Nasiya.",
    },
  },
  plans: {
    title: "Выберите план рассрочки",
    lead: (amount) => `Сумма заказа ${amount}. Ежемесячные платежи по плану списывает Uzum Nasiya.`,
    loading: "Рассчитываем планы рассрочки…",
    groupLabel: "Планы рассрочки",
    months: (count) => `${count} мес.`,
    perMonth: "В месяц",
    total: "Всего к оплате",
    deposit: "Первый взнос",
    firstPayment: "Дата первого платежа",
    unavailable: "Недоступно",
    empty: "Для этого заказа сейчас нет доступных планов рассрочки.",
    choose: "Выберите план, чтобы продолжить.",
    confirm: "Подтвердить план и подписать договор",
    confirming: "Открываем договор…",
    back: "Выбрать другой способ оплаты",
    signHint:
      "Договор вы подпишете на странице Uzum Nasiya. Время на подписание ограничено — откройте страницу и подпишите сразу.",
    retry: "Повторить",
    errorTitle: "Не удалось получить планы рассрочки",
  },
  errors: {
    nasiya_registration_required:
      "Чтобы оплатить в рассрочку, сначала зарегистрируйтесь в Uzum Nasiya.",
    nasiya_refused:
      "Uzum Nasiya сейчас не может предложить вам рассрочку. Выберите другой способ оплаты.",
    nasiya_tariff_unavailable: "Выбранный план рассрочки недоступен. Выберите другой план.",
    order_expired:
      "Время бронирования заказа истекает, на подписание договора не хватает времени. Оформите заказ заново.",
    payment_in_progress:
      "Оплата этого заказа уже идёт. Обновите страницу — статус появится автоматически.",
    provider_unavailable: "Uzum Nasiya сейчас не отвечает. Попробуйте чуть позже.",
    not_payable: "Этот заказ больше нельзя оплатить.",
    already_paid: "Этот заказ уже оплачен.",
  },
  payment: {
    reviewTitle: "Uzum Nasiya проверяет ваш договор",
    reviewBody:
      "Договор подписан, Uzum Nasiya его проверяет. Это может занять несколько часов — страницу можно закрыть. Статус заказа обновится автоматически после подтверждения, и мы сообщим вам.",
  },
};

const en: Copy = {
  title: "Uzum Nasiya — pay in instalments",
  hint: "Pay in parts: a small payment each month",
  placeOrder: "Place order and choose a plan",
  statusCode: (status) => `Uzum Nasiya status code: ${status}`,
  eligibility: {
    loading: "Checking your Uzum Nasiya limit…",
    ready:
      "You can pay in instalments with Uzum Nasiya. You will choose the plan in the next step.",
    limit: (amount) => `Available limit: ${amount}`,
    overLimit: (total, limit) =>
      `The order total (${total}) is above your Uzum Nasiya limit (${limit}). Remove something from the cart or choose another payment method.`,
    registrationTitle: "Register with Uzum Nasiya first",
    registrationBody:
      "To pay in instalments you need to finish registration in Uzum Nasiya. It can take a few hours. When you are done, come back here and check again.",
    reviewTitle: "Uzum Nasiya is reviewing your application",
    reviewBody:
      "Your registration was sent and Uzum Nasiya is reviewing it. It can take a few hours. When there is a decision, check again or choose another payment method.",
    noLink:
      "The registration link is not available right now. Check again or choose another payment method.",
    register: "Register with Uzum Nasiya",
    recheck: "I’ve finished — check again",
    refusedTitle: "Uzum Nasiya cannot offer instalments right now",
    refused: {
      blacklisted:
        "Your account is blacklisted because of overdue payments. Please contact Uzum Nasiya support.",
      blocked: "Your Uzum Nasiya account is blocked. Please contact Uzum Nasiya support.",
      debt: "You have an unpaid debt in Uzum Nasiya. Pay it off and try again.",
      call_centre: "Uzum Nasiya asks you to call its call centre. After the call, try again.",
      overdue: "Your Uzum Nasiya account has an overdue payment. Pay it and try again.",
      unknown: "Uzum Nasiya cannot offer you instalments right now.",
    },
    chooseOther: "Choose another payment method.",
    phoneTitle: "Add a phone number",
    phoneBody: "Uzum Nasiya checks you by your phone number. Add a phone number to your profile.",
    addPhone: "Add a phone number",
    unavailableTitle: "Uzum Nasiya is not responding right now",
    errorTitle: "Could not check your Uzum Nasiya limit",
    retry: "Try again",
    blocked: {
      loading: "Checking the Uzum Nasiya limit…",
      needs_registration: "Register with Uzum Nasiya to place the order.",
      refused: "Uzum Nasiya is not available for this order — choose another payment method.",
      phone_required: "Add a phone number to place the order.",
      unavailable: "Uzum Nasiya is not responding — try again.",
      error: "The Uzum Nasiya limit was not checked — try again.",
      over_limit: "The order total is above your Uzum Nasiya limit.",
    },
  },
  plans: {
    title: "Choose an instalment plan",
    lead: (amount) =>
      `Order total ${amount}. The monthly payments of the plan are collected by Uzum Nasiya.`,
    loading: "Calculating instalment plans…",
    groupLabel: "Instalment plans",
    months: (count) => `${count} ${count === 1 ? "month" : "months"}`,
    perMonth: "Per month",
    total: "Total to pay",
    deposit: "Down payment",
    firstPayment: "First payment date",
    unavailable: "Not available",
    empty: "No instalment plan is available for this order right now.",
    choose: "Choose a plan to continue.",
    confirm: "Confirm the plan and sign the contract",
    confirming: "Opening the contract…",
    back: "Choose another payment method",
    signHint:
      "You sign the contract on the Uzum Nasiya page. The signing time is limited — open the page and sign right away.",
    retry: "Try again",
    errorTitle: "Could not load the instalment plans",
  },
  errors: {
    nasiya_registration_required: "To pay in instalments, please register with Uzum Nasiya first.",
    nasiya_refused:
      "Uzum Nasiya cannot offer you instalments right now. Please choose another payment method.",
    nasiya_tariff_unavailable:
      "The selected instalment plan is not available. Please choose another plan.",
    order_expired:
      "The order’s reservation is ending and there is not enough time to sign a contract. Please place the order again.",
    payment_in_progress:
      "A payment for this order is already in progress. Refresh the page — the status will appear automatically.",
    provider_unavailable: "Uzum Nasiya is not responding right now. Please try again in a moment.",
    not_payable: "This order can no longer be paid.",
    already_paid: "This order is already paid.",
  },
  payment: {
    reviewTitle: "Uzum Nasiya is reviewing your contract",
    reviewBody:
      "The contract is signed and Uzum Nasiya is checking it. It can take a few hours — you can close this page. The order status updates automatically once it is confirmed, and we will let you know.",
  },
};

export const nasiyaCopy = { uz, ru, en } satisfies CopySet<typeof uz>;
export type NasiyaCopy = Copy;
