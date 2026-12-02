import { createFormatter } from "@/lib/format";
import type { CopySet } from "@/lib/i18n/copy";

/**
 * Texts of the dashboard's insight blocks (backend B5) in uz / ru / en: the change against the
 * previous period on the stat cards, the appointment KPIs, the appointment and order charts'
 * drill-down hints, the orders-by-status and top-products lists and the analytics cards (funnels
 * and top searches).
 */
const uzN = createFormatter("uz").number;
const ruN = createFormatter("ru").number;
const enN = createFormatter("en").number;

type Direction = "up" | "down" | "flat";

const uz = {
  delta: {
    none: "—",
    noBase: "Oldingi davrda ma’lumot yo‘q, solishtirib bo‘lmaydi",
    vsYesterday: "kechagiga nisbatan",
    vsDays: (days: number) => `oldingi ${uzN(days)} kunga nisbatan`,
    points: (value: string) => `${value} p.p.`,
    aria: (direction: Direction, value: string, vs: string) =>
      `${{ up: "oshdi", down: "kamaydi", flat: "o‘zgarmadi" }[direction]} ${value}, ${vs}`,
    sparkline: (label: string) => `${label}: davr dinamikasi`,
  },
  appointments: {
    title: "Qabullar",
    booked: "Band qilingan",
    bookedNote: "so‘ralgan, tasdiqlangan yoki o‘tgan",
    completed: "Yakunlangan",
    completedNote: "mijoz keldi",
    cancelled: "Bekor qilingan",
    cancelledNote: "bekor yoki rad etilgan",
    noShowRate: "Kelmaganlar ulushi",
    noShowNote: (count: number) => `${uzN(count)} ta kelmagan`,
    noShowEmpty: "band qilingan qabul yo‘q",
    revenue: "Qabullar tushumi",
    revenueNote: "so‘m · yakunlangan qabullar",
    board: "Qabullar jadvali",
  },
  charts: {
    appointments: "Qabullar soni",
    appointmentsValue: (n: number) => `${uzN(n)} ta qabul`,
    appointmentsEmpty: "Bu davrda qabul yo‘q",
    hintOpen: (chart: string, target: string) =>
      `${chart} — strelkalar bilan ko‘ring, Enter bosib ${target} ochiladi`,
    targetOrders: "shu davr buyurtmalari",
    targetAppointments: "shu kun qabullari",
    openBucket: (label: string, value: string) => `${label}: ${value}. Ochish`,
    ordersInBucket: (n: number) => `${uzN(n)} ta buyurtma`,
    tableCaption: "Davrlar bo‘yicha tushum, buyurtmalar va qabullar",
    colPeriod: "Davr",
    colRevenue: "Tushum, so‘m",
    colOrders: "Buyurtmalar",
    colAppointments: "Qabullar",
  },
  status: {
    title: "Buyurtmalar holati bo‘yicha",
    note: "davrda yaratilgan buyurtmalar",
    list: "Buyurtmalar holati ro‘yxati",
    row: (status: string, count: string, share: string) => `${status}: ${count} ta, ${share}%`,
    open: (status: string) => `${status} buyurtmalarini ochish`,
    empty: "Bu davrda buyurtma yo‘q",
  },
  products: {
    title: "Eng ko‘p sotilgan mahsulotlar",
    note: "tushum bo‘yicha, 5 tagacha",
    list: "Eng ko‘p sotilgan mahsulotlar ro‘yxati",
    quantity: (n: number) => `${uzN(n)} dona`,
    open: (name: string) => `${name} mahsulotini ochish`,
    empty: "Bu davrda to‘langan buyurtma yo‘q",
  },
  funnel: {
    title: "Do‘kon voronkasi",
    sessions: (n: number) => `${uzN(n)} ta sessiya`,
    steps: {
      productView: "Mahsulot ko‘rildi",
      addToCart: "Savatga qo‘shildi",
      checkoutStart: "Rasmiylashtirish boshlandi",
      purchase: "Xarid qilindi",
    },
    bookingTitle: "Qabulga yozilish",
    bookingSteps: { bookingStart: "Yozilish boshlandi", bookingConfirmed: "Tasdiqlandi" },
    ofPrevious: (percent: string) => `oldingisidan ${percent}%`,
    ofFirst: (percent: string) => `boshidan ${percent}%`,
    row: (step: string, count: string, previous: string) => `${step}: ${count}, ${previous}`,
    list: "Voronka bosqichlari",
    empty: "Bu davrda hodisa yozilmagan",
    unavailable: "Statistika hozircha mavjud emas. Keyinroq qayta urinib ko‘ring.",
  },
  searches: {
    title: "Eng ko‘p qidirilganlar",
    note: "do‘kondagi qidiruv so‘zlari",
    list: "Qidiruv so‘zlari ro‘yxati",
    count: (n: number) => `${uzN(n)} marta`,
    empty: "Bu davrda qidiruv yo‘q",
  },
};

export type DashboardInsightsCopy = typeof uz;

const ru: DashboardInsightsCopy = {
  delta: {
    none: "—",
    noBase: "В прошлом периоде нет данных, сравнить нельзя",
    vsYesterday: "к вчерашнему дню",
    vsDays: (days: number) => `к предыдущим ${ruN(days)} дн.`,
    points: (value: string) => `${value} п.п.`,
    aria: (direction: Direction, value: string, vs: string) =>
      `${{ up: "выросло на", down: "снизилось на", flat: "без изменений," }[direction]} ${value}, ${vs}`,
    sparkline: (label: string) => `${label}: динамика за период`,
  },
  appointments: {
    title: "Записи",
    booked: "Забронировано",
    bookedNote: "запрошены, подтверждены или состоялись",
    completed: "Состоялось",
    completedNote: "клиент пришёл",
    cancelled: "Отменено",
    cancelledNote: "отменены или отклонены",
    noShowRate: "Доля неявок",
    noShowNote: (count: number) => `неявок: ${ruN(count)}`,
    noShowEmpty: "нет забронированных записей",
    revenue: "Выручка с записей",
    revenueNote: "сум · состоявшиеся записи",
    board: "Расписание записей",
  },
  charts: {
    appointments: "Количество записей",
    appointmentsValue: (n: number) => `записей: ${ruN(n)}`,
    appointmentsEmpty: "В этом периоде нет записей",
    hintOpen: (chart: string, target: string) =>
      `${chart} — смотрите стрелками, Enter открывает ${target}`,
    targetOrders: "заказы этого периода",
    targetAppointments: "записи этого дня",
    openBucket: (label: string, value: string) => `${label}: ${value}. Открыть`,
    ordersInBucket: (n: number) => `заказов: ${ruN(n)}`,
    tableCaption: "Выручка, заказы и записи по периодам",
    colPeriod: "Период",
    colRevenue: "Выручка, сум",
    colOrders: "Заказы",
    colAppointments: "Записи",
  },
  status: {
    title: "Заказы по статусам",
    note: "заказы, созданные за период",
    list: "Список статусов заказов",
    row: (status: string, count: string, share: string) => `${status}: ${count} шт., ${share}%`,
    open: (status: string) => `Открыть заказы: ${status}`,
    empty: "В этом периоде нет заказов",
  },
  products: {
    title: "Самые продаваемые товары",
    note: "по выручке, до 5",
    list: "Список самых продаваемых товаров",
    quantity: (n: number) => `${ruN(n)} шт.`,
    open: (name: string) => `Открыть товар ${name}`,
    empty: "В этом периоде нет оплаченных заказов",
  },
  funnel: {
    title: "Воронка магазина",
    sessions: (n: number) => `сессий: ${ruN(n)}`,
    steps: {
      productView: "Просмотр товара",
      addToCart: "Добавлено в корзину",
      checkoutStart: "Начато оформление",
      purchase: "Покупка",
    },
    bookingTitle: "Запись на приём",
    bookingSteps: { bookingStart: "Запись начата", bookingConfirmed: "Подтверждена" },
    ofPrevious: (percent: string) => `${percent}% от предыдущего`,
    ofFirst: (percent: string) => `${percent}% от начала`,
    row: (step: string, count: string, previous: string) => `${step}: ${count}, ${previous}`,
    list: "Этапы воронки",
    empty: "В этом периоде нет событий",
    unavailable: "Статистика пока недоступна. Попробуйте позже.",
  },
  searches: {
    title: "Частые запросы",
    note: "поисковые запросы в магазине",
    list: "Список поисковых запросов",
    count: (n: number) => `${ruN(n)} раз`,
    empty: "В этом периоде нет поисков",
  },
};

const en: DashboardInsightsCopy = {
  delta: {
    none: "—",
    noBase: "No data in the previous period, nothing to compare",
    vsYesterday: "vs yesterday",
    vsDays: (days: number) => `vs previous ${enN(days)} days`,
    points: (value: string) => `${value} pp`,
    aria: (direction: Direction, value: string, vs: string) =>
      `${{ up: "up", down: "down", flat: "unchanged," }[direction]} ${value} ${vs}`,
    sparkline: (label: string) => `${label}: trend over the period`,
  },
  appointments: {
    title: "Appointments",
    booked: "Booked",
    bookedNote: "requested, confirmed or attended",
    completed: "Completed",
    completedNote: "the customer came",
    cancelled: "Cancelled",
    cancelledNote: "cancelled or rejected",
    noShowRate: "No-show rate",
    noShowNote: (count: number) => `${enN(count)} no-shows`,
    noShowEmpty: "no booked appointments",
    revenue: "Appointment revenue",
    revenueNote: "UZS · attended appointments",
    board: "Appointments board",
  },
  charts: {
    appointments: "Appointments",
    appointmentsValue: (n: number) => `${enN(n)} appointments`,
    appointmentsEmpty: "No appointments in this period",
    hintOpen: (chart: string, target: string) =>
      `${chart} — browse with the arrow keys, Enter opens ${target}`,
    targetOrders: "the orders of that period",
    targetAppointments: "the appointments of that day",
    openBucket: (label: string, value: string) => `${label}: ${value}. Open`,
    ordersInBucket: (n: number) => `${enN(n)} orders`,
    tableCaption: "Revenue, orders and appointments by period",
    colPeriod: "Period",
    colRevenue: "Revenue, UZS",
    colOrders: "Orders",
    colAppointments: "Appointments",
  },
  status: {
    title: "Orders by status",
    note: "orders created in the period",
    list: "Order statuses",
    row: (status: string, count: string, share: string) => `${status}: ${count}, ${share}%`,
    open: (status: string) => `Open ${status} orders`,
    empty: "No orders in this period",
  },
  products: {
    title: "Top products",
    note: "by revenue, up to 5",
    list: "Top products",
    quantity: (n: number) => `${enN(n)} pcs`,
    open: (name: string) => `Open product ${name}`,
    empty: "No paid orders in this period",
  },
  funnel: {
    title: "Store funnel",
    sessions: (n: number) => `${enN(n)} sessions`,
    steps: {
      productView: "Viewed a product",
      addToCart: "Added to cart",
      checkoutStart: "Started checkout",
      purchase: "Purchased",
    },
    bookingTitle: "Booking",
    bookingSteps: { bookingStart: "Started booking", bookingConfirmed: "Confirmed" },
    ofPrevious: (percent: string) => `${percent}% of previous`,
    ofFirst: (percent: string) => `${percent}% of first`,
    row: (step: string, count: string, previous: string) => `${step}: ${count}, ${previous}`,
    list: "Funnel steps",
    empty: "No events recorded in this period",
    unavailable: "Analytics are not available right now. Try again later.",
  },
  searches: {
    title: "Top searches",
    note: "search terms used in the shop",
    list: "Search terms",
    count: (n: number) => `${enN(n)} times`,
    empty: "No searches in this period",
  },
};

export const dashboardInsightsCopy = { uz, ru, en } satisfies CopySet<typeof uz>;
