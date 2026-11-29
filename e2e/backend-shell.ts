import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Test-only access to the backend's fake-provider switches through its
 * management shell (`uv run python manage.py shell`), for outcomes no API
 * exposes: the admin API cannot set `Order.metadata.fake` (design 03 §1.3).
 * Used only by the e2e specs, never by `src/`.
 *
 * `E2E_BACKEND_DIR` is the backend checkout (the directory with
 * `manage.py`); unset, the specs that need it are skipped. Its `.env` is
 * loaded into the shell's environment (Django reads `os.environ` only),
 * nothing of it is printed. The backend must run with fake integrations
 * and `CELERY_TASK_ALWAYS_EAGER` (the local settings), so a cancel tries
 * the Click refund at once.
 */
export const BACKEND_DIR = process.env.E2E_BACKEND_DIR;

/** Reads `KEY=VALUE` lines of the backend's `.env` (no expansion, quotes stripped). */
function backendEnv(dir: string): Record<string, string> {
  const file = join(dir, ".env");
  if (!existsSync(file)) return {};
  const env: Record<string, string> = {};
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match) continue;
    env[match[1]!] = match[2]!.trim().replace(/^(['"])(.*)\1$/, "$2");
  }
  return env;
}

/**
 * Runs `code` in the backend's Django shell and returns its stdout. `env`
 * overrides the shell's Django settings for that one run (read from
 * `os.environ`), after the suite's and the `.env` values.
 */
function djangoShell(code: string, env: Record<string, string> = {}): string {
  if (!BACKEND_DIR) throw new Error("E2E_BACKEND_DIR is not set");
  return execFileSync("uv", ["run", "python", "manage.py", "shell", "-c", code], {
    cwd: BACKEND_DIR,
    env: { ...process.env, ...backendEnv(BACKEND_DIR), ...env },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 60_000,
  });
}

/**
 * The fake Click's scenario of one order (`Order.metadata.fake.click`):
 * `refund: "failed"` makes its refund fail; `status` forces what Click's
 * status check answers (`"paid"`, `"reversed"`, `"down"`), else it answers
 * "paid" until a refund reversed the payment.
 */
export interface FakeClickScenario {
  refund?: "succeeded" | "failed" | "unknown" | "down";
  status?: "paid" | "reversed" | "down";
}

/** Sets `Order.metadata.fake.click` of `orderId`, keeping the rest of its metadata. */
export function setFakeClickScenario(orderId: number, scenario: FakeClickScenario): void {
  const code = [
    "import json",
    "from glowderma.commerce.models import Order",
    `order = Order.objects.get(pk=${Number(orderId)})`,
    "metadata = order.metadata if isinstance(order.metadata, dict) else {}",
    "fake = metadata.get('fake') if isinstance(metadata.get('fake'), dict) else {}",
    `fake['click'] = json.loads(${JSON.stringify(JSON.stringify(scenario))})`,
    "metadata['fake'] = fake",
    "order.metadata = metadata",
    "order.save(update_fields=['metadata'])",
    "print(json.dumps(order.metadata['fake']['click']))",
  ].join("\n");
  const answer = djangoShell(code).trim().split("\n").at(-1) ?? "";
  if (JSON.stringify(JSON.parse(answer)) !== JSON.stringify(scenario)) {
    throw new Error(`the backend did not store the Click scenario of order ${orderId}: ${answer}`);
  }
}

/**
 * Removes Click's payment id (`Payment.provider_state.click_paydoc_id`) from
 * the order's Click payment, as on a seeded or legacy payment. A refund of
 * it is then manual from the start (`Refund.manual_reason` `no_paydoc`), and
 * closing a failed one cannot ask Click (409 `conflict`, M3).
 */
export function dropClickPaydoc(orderId: number): void {
  const code = [
    "import json",
    "from glowderma.payments.models import Payment",
    `payments = list(Payment.objects.filter(order_id=${Number(orderId)}, provider='click'))`,
    "for payment in payments:",
    "    state = dict(payment.provider_state or {})",
    "    state.pop('click_paydoc_id', None)",
    "    payment.provider_state = state",
    "    payment.save(update_fields=['provider_state'])",
    `left = Payment.objects.filter(order_id=${Number(orderId)}, provider='click', provider_state__has_key='click_paydoc_id').count()`,
    "print(json.dumps({'payments': len(payments), 'left': left}))",
  ].join("\n");
  const answer = JSON.parse(djangoShell(code).trim().split("\n").at(-1) ?? "{}");
  if (!(answer.payments > 0) || answer.left !== 0) {
    throw new Error(
      `the backend kept a Click payment id on order ${orderId}: ${JSON.stringify(answer)}`,
    );
  }
}

/**
 * Processing Click orders whose paid Click payment still carries Click's
 * payment id, newest first. The Click specs take their order from these
 * only: an order a stopped run left without the id (between
 * `dropClickPaydoc` and its cancel) would give a `no_paydoc` refund instead
 * of a failed one and break every later run until `seed_demo --reset`.
 */
export function clickOrdersWithPaydoc(): number[] {
  const code = [
    "import json",
    "from glowderma.commerce.models import Order",
    "ids = (Order.objects.filter(status='processing', payment_provider='click', payments__provider='click',",
    "      payments__status='paid', payments__provider_state__has_key='click_paydoc_id')",
    "      .order_by('-pk').values_list('pk', flat=True).distinct())",
    "print(json.dumps(list(ids)))",
  ].join("\n");
  const answer: unknown = JSON.parse(djangoShell(code).trim().split("\n").at(-1) ?? "[]");
  if (!Array.isArray(answer) || !answer.every((id) => Number.isInteger(id))) {
    throw new Error(`the backend did not list Click orders: ${JSON.stringify(answer)}`);
  }
  return answer as number[];
}

/**
 * Moves the spec's campaign `title` from `from` to `to` without any task
 * (`sending`: its send started, as the beat does when it is due, with
 * `started_at` set; `scheduled`: back again), so the board meets the
 * backend's 409 on «Yuborishni bekor qilish». Nothing is sent.
 */
export function setCampaignState(
  title: string,
  from: "scheduled" | "sending",
  to: "scheduled" | "sending",
): void {
  const code = [
    "import json",
    "from django.utils import timezone",
    "from glowderma.notifications.models import Campaign",
    `title = json.loads(${JSON.stringify(JSON.stringify(title))})`,
    `fields = {'state': '${to}', 'started_at': timezone.now() if '${to}' == 'sending' else None}`,
    // The state constraint: a send has live tallies, a waiting campaign none.
    `fields.update(sent=0, failed=0) if '${to}' == 'sending' else fields.update(sent=None, failed=None)`,
    `changed = Campaign.objects.filter(title=title, state='${from}').update(**fields)`,
    "print(json.dumps({'changed': changed}))",
  ].join("\n");
  const answer = JSON.parse(djangoShell(code).trim().split("\n").at(-1) ?? "{}");
  if (answer.changed !== 1) {
    throw new Error(`the backend moved ${JSON.stringify(answer)} campaigns «${title}» to ${to}`);
  }
}

/* --- Campaign approval specs (test-only) --- */

/**
 * An ordinary (non-superuser) staff account for the "staff sees no
 * privileged controls" spec: created or updated to `password`, active,
 * never a superuser or manager, and without Django console access
 * (`is_staff`, which the admin API does not need). Deleted again with
 * `deleteStaffAccounts`.
 */
export function ensureStaffAccount(email: string, password: string): void {
  if (!email.startsWith("e2e")) throw new Error("only e2e accounts are created");
  const code = [
    "import json",
    "from glowderma.accounts.models import StaffUser",
    `email = json.loads(${JSON.stringify(JSON.stringify(email))})`,
    `password = json.loads(${JSON.stringify(JSON.stringify(password))})`,
    "user, _ = StaffUser.objects.get_or_create(email=email, defaults={'full_name': 'E2E xodim'})",
    "user.is_active = True",
    "user.is_superuser = False",
    "user.is_manager = False",
    "user.set_password(password)",
    "user.save()",
    "print(json.dumps({'id': user.pk, 'superuser': user.is_superuser}))",
  ].join("\n");
  const answer = shellJson<{ id: number; superuser: boolean }>(code);
  if (!answer.id || answer.superuser) {
    throw new Error(`the backend did not prepare the staff account: ${JSON.stringify(answer)}`);
  }
}

/* --- Specialist workspace spec (test-only) --- */

/** The clinic `ensureSpecialistAccount` assigns (never matched by `deleteClinicRows("e2e klinika")`). */
export const SPECIALIST_CLINIC = "e2e ishxona klinikasi";

/**
 * The Specialist account of the workspace spec, reset to a known start: created or updated to
 * `password`, active, role `specialist` (never a superuser, manager or console user, which the
 * backend's role constraint forbids anyway), no forced password change; its own profile is an
 * unpublished draft at the `clinic` (created when missing) with no discipline, bio, photo or
 * experience, no weekly hours, overrides or blocked periods. Services a previous run left are
 * deleted, or deactivated when they were booked (a booked service is never deleted; their
 * appointments stay, `AppointmentEvent` being append-only). Returns the profile id.
 */
export function ensureSpecialistAccount(
  email: string,
  password: string,
  clinic: string = SPECIALIST_CLINIC,
): number {
  if (!email.startsWith("e2e")) throw new Error("only e2e accounts are created");
  if (!clinic.startsWith("e2e")) throw new Error("only e2e clinics are assigned");
  const code = [
    "import json",
    "from glowderma.accounts.models import StaffUser",
    "from glowderma.professionals.models import BlockedPeriod, Location, Professional, Service, WorkingHours, WorkingHoursOverride",
    `email = json.loads(${JSON.stringify(JSON.stringify(email))})`,
    `password = json.loads(${JSON.stringify(JSON.stringify(password))})`,
    `clinic_name = json.loads(${JSON.stringify(JSON.stringify(clinic))})`,
    "user, _ = StaffUser.objects.get_or_create(email=email, defaults={'full_name': 'E2E Mutaxassis'})",
    "user.full_name = user.full_name or 'E2E Mutaxassis'",
    "user.role = 'specialist'",
    "user.is_active = True",
    "user.is_superuser = False",
    "user.is_manager = False",
    "user.is_staff = False",
    "user.must_change_password = False",
    "user.set_password(password)",
    "user.save()",
    "clinic, _ = Location.objects.get_or_create(name_uz=clinic_name, defaults={'address_uz': 'Toshkent, Mirobod, Afrosiyob ko‘chasi, 7 (e2e)'})",
    "Location.objects.filter(pk=clinic.pk).update(is_active=True)",
    "profile = Professional.objects.filter(staff_user=user).first()",
    "if profile is None:",
    "    profile = Professional(staff_user=user, name=user.full_name, is_active=False)",
    "profile.is_active = False",
    "profile.location = clinic",
    "profile.role = ''",
    "profile.bio_uz = profile.bio_ru = profile.bio_en = ''",
    "profile.experience_years = None",
    "profile.photo = ''",
    "profile.save()",
    "profile.additional_locations.clear()",
    "WorkingHours.objects.filter(professional=profile).delete()",
    "WorkingHoursOverride.objects.filter(professional=profile).delete()",
    "BlockedPeriod.objects.filter(professional=profile).delete()",
    "services = Service.objects.filter(professional=profile)",
    "services.filter(appointments__isnull=False).update(is_active=False)",
    "services.filter(appointments__isnull=True).delete()",
    "print(json.dumps({'id': profile.pk, 'role': user.role, 'location': profile.location_id}))",
  ].join("\n");
  const answer = shellJson<{ id: number; role: string; location: number | null }>(code);
  if (!answer.id || answer.role !== "specialist" || !answer.location) {
    throw new Error(`the backend did not prepare the specialist: ${JSON.stringify(answer)}`);
  }
  return answer.id;
}

/**
 * Two customer phones for the specialist's bookings: `known`, an active customer's (+998), and
 * `fresh`, a valid +998 number no customer has, so the booking dialog asks for the walk-in's
 * name. A walk-in customer it creates stays (customers are never deleted, decision A1).
 */
export function customerPhones(): { known: string; fresh: string } {
  const code = [
    "import json, random",
    "from glowderma.accounts.models import Customer",
    "known = Customer.objects.filter(status='active', phone__startswith='+998').order_by('pk').values_list('phone', flat=True).first()",
    "fresh = None",
    "while fresh is None or Customer.objects.filter(phone=fresh).exists():",
    "    fresh = '+99890' + ''.join(random.choice('0123456789') for _ in range(7))",
    "print(json.dumps({'known': known, 'fresh': fresh}))",
  ].join("\n");
  const answer = shellJson<{ known: string | null; fresh: string }>(code);
  if (!answer.known) throw new Error("the backend has no active customer with a phone");
  return { known: answer.known, fresh: answer.fresh };
}

/**
 * Gives the customer with `phone` an active pushable device (a fake FCM
 * token the fake provider accepts), so a superuser can register it as a
 * test device and test pushes have somewhere to go. Returns the device id.
 */
export function ensurePushableDevice(phone: string): number {
  const code = [
    "import json",
    "from glowderma.accounts.models import Customer, Device",
    `phone = json.loads(${JSON.stringify(JSON.stringify(phone))})`,
    "customer = Customer.objects.get(phone=phone, status='active')",
    "device = customer.devices.filter(is_active=True, push_enabled=True).exclude(fcm_token='').order_by('-last_active_at').first()",
    "if device is None:",
    "    device = Device.objects.create(customer=customer, fid=f'e2e-{customer.pk}', platform='android', model='E2E Android', fcm_token=f'e2e-token-{customer.pk}', push_enabled=True, is_active=True)",
    "print(json.dumps({'id': device.pk}))",
  ].join("\n");
  const answer = shellJson<{ id: number }>(code);
  if (!answer.id) throw new Error(`the backend did not prepare a device for ${phone}`);
  return answer.id;
}

/**
 * Runs the campaign beat once, as Celery would every minute: the due
 * approved campaigns start (eager Celery sends them to the fake FCM inside
 * the call) and campaigns being stopped are finalised. Returns the ids the
 * beat started. The backend must run with `CAMPAIGN_APPROVAL_DELAY_MINUTES=0`
 * for a just-approved campaign to be due.
 */
export function runCampaignBeat(): number[] {
  const code = [
    "import json",
    "from glowderma.notifications.services import finalise_stopping_campaigns, start_due_campaigns",
    "started = start_due_campaigns()",
    "finalise_stopping_campaigns()",
    "print(json.dumps([int(pk) for pk in started]))",
  ].join("\n");
  return shellJson<number[]>(code);
}

/**
 * Starts the approved campaign `title` the way the beat does when it is due
 * and sends its first batch of `batchSize` pushes (fake FCM), nothing more:
 * the shell runs without eager Celery (an in-memory broker nobody consumes),
 * so the next batch stays in the outbox and the campaign is left `sending`
 * mid-way, where the board offers «Favqulodda to‘xtatish». `runCampaignOutbox`
 * delivers the outbox afterwards. Returns the recipients and what went out.
 */
export function startCampaignSendPartially(
  title: string,
  batchSize: number,
): { id: number; recipients: number; sent: number; failed: number } {
  const code = [
    "import json",
    "from django.db import transaction",
    "from glowderma.notifications import services",
    "from glowderma.notifications.models import Campaign",
    `title = json.loads(${JSON.stringify(JSON.stringify(title))})`,
    "with transaction.atomic():",
    "    campaign = Campaign.objects.select_for_update().get(title=title, state='scheduled')",
    "    services._start(campaign)", // what start_due_campaigns does to a due row
    "    campaign.save()",
    "services.send_batch(campaign.pk, 0)",
    "campaign.refresh_from_db()",
    "print(json.dumps({'id': campaign.pk, 'recipients': campaign.recipient_count, 'sent': campaign.sent, 'failed': campaign.failed, 'state': campaign.state}))",
  ].join("\n");
  const answer = shellJson<{
    id: number;
    recipients: number;
    sent: number;
    failed: number;
    state: string;
  }>(code, {
    CELERY_TASK_ALWAYS_EAGER: "false",
    CELERY_BROKER_URL: "memory://",
    CAMPAIGN_BATCH_SIZE: String(batchSize),
  });
  if (answer.state !== "sending" || answer.sent + answer.failed !== batchSize) {
    throw new Error(`the backend did not leave «${title}» mid-send: ${JSON.stringify(answer)}`);
  }
  return answer;
}

/**
 * Delivers the outbox once, as the `core.dispatch_outbox` beat does every 10 s
 * (eager Celery, fake FCM): the pending `campaign.send_batch` messages run,
 * so a campaign being stopped is finalised by its next batch. Then the
 * campaign beat's sweeper runs too. Returns the campaign states by title.
 */
export function runCampaignOutbox(titles: string[]): Record<string, string> {
  const code = [
    "import json",
    "from glowderma.core.tasks import dispatch_outbox",
    "from glowderma.notifications.models import Campaign",
    "from glowderma.notifications.services import finalise_stopping_campaigns",
    `titles = json.loads(${JSON.stringify(JSON.stringify(titles))})`,
    "dispatch_outbox()",
    "finalise_stopping_campaigns()",
    "print(json.dumps({c.title: c.state for c in Campaign.objects.filter(title__in=titles)}))",
  ].join("\n");
  return shellJson<Record<string, string>>(code);
}

/** Removes the test devices a spec registered (labels starting with `prefix`), hard, so a rerun registers afresh. */
export function deleteTestDevices(prefix: string): number {
  const code = [
    "import json",
    "from glowderma.notifications.models import TestDevice",
    `prefix = json.loads(${JSON.stringify(JSON.stringify(prefix))})`,
    "print(json.dumps(TestDevice.objects.filter(label__startswith=prefix).delete()[0]))",
  ].join("\n");
  return shellJson<number>(code);
}

/* --- Gap closure specs: arrange and clean up what no API can (test-only) --- */

/** The last line of a shell run, parsed as JSON. */
function shellJson<T>(code: string, env: Record<string, string> = {}): T {
  return JSON.parse(djangoShell(code, env).trim().split("\n").at(-1) ?? "null") as T;
}

/**
 * Removes the specialists, their services and the clinics a spec created (names starting with
 * `prefix`, never a seeded one): the admin API never deletes specialists or clinics (§2.17), and
 * the spec books no appointment, so nothing protects them. Every service belongs to one
 * specialist, so the services of those specialists go first (then any other `prefix` service).
 */
export function deleteClinicRows(prefix: string): {
  specialists: number;
  services: number;
  clinics: number;
} {
  if (!prefix.startsWith("e2e")) throw new Error("only e2e clinic rows are deleted");
  const code = [
    "import json",
    "from django.db.models import Q",
    "from glowderma.professionals.models import Location, Professional, Service",
    `prefix = json.loads(${JSON.stringify(JSON.stringify(prefix))})`,
    "s = Service.objects.filter(Q(professional__name__startswith=prefix) | Q(name_uz__startswith=prefix)).delete()[0]",
    "p = Professional.objects.filter(name__startswith=prefix).delete()[0]",
    "c = Location.objects.filter(name_uz__startswith=prefix).delete()[0]",
    "print(json.dumps({'specialists': p, 'services': s, 'clinics': c}))",
  ].join("\n");
  return shellJson(code);
}

/**
 * Removes the staff accounts a spec invited (emails starting with `prefix`; never the seeded
 * admin). An account that signed in keeps its sessions (`AuthSession.staff` is PROTECT, so the
 * audit trail never loses a session's owner): those go first.
 */
export function deleteStaffAccounts(prefix: string): number {
  if (!prefix.startsWith("e2e")) throw new Error("only e2e accounts are deleted");
  const code = [
    "import json",
    "from glowderma.accounts.models import AuthSession, StaffUser",
    `prefix = json.loads(${JSON.stringify(JSON.stringify(prefix))})`,
    "AuthSession.objects.filter(staff__email__startswith=prefix).delete()",
    "print(json.dumps(StaffUser.objects.filter(email__startswith=prefix).delete()[0]))",
  ].join("\n");
  return shellJson<number>(code);
}

/** Removes the categories (slug prefix) and banners (Uzbek title prefix) a spec left behind. */
export function deleteCatalogRows(slugPrefix: string, titlePrefix: string): void {
  const code = [
    "import json",
    "from glowderma.catalog.models import Banner, Category",
    `slug = json.loads(${JSON.stringify(JSON.stringify(slugPrefix))})`,
    `title = json.loads(${JSON.stringify(JSON.stringify(titlePrefix))})`,
    "c = Category.objects.filter(slug__startswith=slug, products__isnull=True).delete()[0]",
    "b = Banner.objects.filter(title_uz__startswith=title).delete()[0]",
    "print(json.dumps({'categories': c, 'banners': b}))",
  ].join("\n");
  shellJson(code);
}

/**
 * Adds `count` cancelled campaigns titled `<prefix> <n>` (scheduled for 31
 * December 9999, never sent), so the history has more than one page; the
 * seed has four. `deleteCampaigns` removes them again.
 */
export function createCancelledCampaigns(prefix: string, count: number): number {
  const code = [
    "import json",
    "from datetime import datetime",
    "from zoneinfo import ZoneInfo",
    "from django.utils import timezone",
    "from glowderma.notifications.models import Campaign",
    `prefix = json.loads(${JSON.stringify(JSON.stringify(prefix))})`,
    "far = datetime(9999, 12, 31, 10, tzinfo=ZoneInfo('Asia/Tashkent'))",
    `rows = [Campaign(kind='general', title=f'{prefix} {n:02d}', body='E2E tarix: yuborilmaydi.', audience_type='all', link_kind='none', state='cancelled', scheduled_at=far, cancelled_at=timezone.now(), recipient_count=0) for n in range(1, ${Number(count)} + 1)]`,
    "print(json.dumps(len(Campaign.objects.bulk_create(rows))))",
  ].join("\n");
  return shellJson<number>(code);
}

export function deleteCampaigns(prefix: string): number {
  const code = [
    "import json",
    "from glowderma.notifications.models import Campaign",
    `prefix = json.loads(${JSON.stringify(JSON.stringify(prefix))})`,
    "print(json.dumps(Campaign.objects.filter(title__startswith=prefix).delete()[0]))",
  ].join("\n");
  return shellJson<number>(code);
}

const SEO_FIELDS = ["uz", "ru", "en"].flatMap((l) => [`seo_title_${l}`, `seo_description_${l}`]);

/**
 * Puts a product's website fields back after a stopped SEO spec: its slug,
 * its English description and empty SEO texts (the seed has none). Written
 * with `update()`, so no audit row and no `last_change`.
 */
export function restoreProductSeo(id: number, slug: string, enDescription: string): void {
  const code = [
    "import json",
    "from glowderma.catalog.models import Product",
    `slug = json.loads(${JSON.stringify(JSON.stringify(slug))})`,
    `desc = json.loads(${JSON.stringify(JSON.stringify(enDescription))})`,
    `fields = {f: '' for f in ${JSON.stringify(SEO_FIELDS)}}`,
    `print(json.dumps(Product.objects.filter(pk=${Number(id)}).update(slug=slug, description_en=desc, **fields)))`,
  ].join("\n");
  shellJson(code);
}

/** Empties a category's SEO texts again (the seed has none). */
export function clearCategorySeo(slug: string): void {
  const code = [
    "import json",
    "from glowderma.catalog.models import Category",
    `slug = json.loads(${JSON.stringify(JSON.stringify(slug))})`,
    `fields = {f: '' for f in ${JSON.stringify(SEO_FIELDS)}}`,
    "print(json.dumps(Category.objects.filter(slug=slug).update(**fields)))",
  ].join("\n");
  shellJson(code);
}

/* --- Yandex Delivery specs (test-only; INTERFACES-dispatch) --- */

/** What `openYandexWarehouse` changed, for `restoreYandexWarehouse`. */
export interface YandexWarehouseSnapshot {
  settings: Record<string, string | number | boolean | null>;
  hours: Array<[weekday: number, opensAt: string, closesAt: string]>;
  closures: Array<[date: string, opensAt: string | null, closesAt: string | null, note: string]>;
}

const WAREHOUSE_FIELDS = {
  warehouse_name: "GlowDerma ombori (e2e)",
  warehouse_address: "Toshkent, Amir Temur shoh ko‘chasi, 1",
  warehouse_latitude: "41.299496",
  warehouse_longitude: "69.240073",
  contact_name: "Ombor",
  contact_phone: "+998901234567",
  contact_email: "ombor@glowderma.uz",
  courier_comment: "",
  standard_enabled: true,
  express_enabled: true,
  prep_minutes: 0,
  dispatch_cutoff_minutes: 0,
  returns_accepted: true,
  dispatch_suspended: false,
  suspended_until: null,
} as const;

/**
 * Makes the Yandex warehouse dispatchable right now, as the backend's own
 * dispatch tests do (`commerce/tests/yandex_dispatch_support.open_warehouse`):
 * point A complete, both methods on, open the whole day every day, no prep
 * time or cutoff, no suspension and no closure today. Returns what it
 * changed; `restoreYandexWarehouse` puts it back. Ops console data — the
 * admin API has no endpoint for it (plan decision 13).
 */
export function openYandexWarehouse(): YandexWarehouseSnapshot {
  const code = [
    "import json",
    "from datetime import time",
    "from decimal import Decimal",
    "from glowderma.core import timeutils",
    "from glowderma.delivery.models import DeliverySettings, WarehouseClosure, WarehouseHours",
    `values = json.loads(${JSON.stringify(JSON.stringify(WAREHOUSE_FIELDS))})`,
    "row = DeliverySettings.objects.get(pk=1)",
    "safe = lambda v: str(v) if isinstance(v, Decimal) else (v.isoformat() if hasattr(v, 'isoformat') else v)",
    "before = {name: safe(getattr(row, name)) for name in values}",
    "hours = [[h.weekday, h.opens_at.isoformat(), h.closes_at.isoformat()] for h in WarehouseHours.objects.all()]",
    "today = timeutils.now().astimezone(timeutils.TASHKENT).date()",
    "closed = WarehouseClosure.objects.filter(date=today)",
    "closures = [[c.date.isoformat(), c.opens_at.isoformat() if c.opens_at else None, c.closes_at.isoformat() if c.closes_at else None, c.note] for c in closed]",
    "closed.delete()",
    "DeliverySettings.objects.filter(pk=1).update(**values)",
    "for weekday in range(7):",
    "    WarehouseHours.objects.update_or_create(weekday=weekday, defaults={'opens_at': time(0), 'closes_at': time(23, 59, 59)})",
    "print(json.dumps({'settings': before, 'hours': hours, 'closures': closures}))",
  ].join("\n");
  const answer = shellJson<YandexWarehouseSnapshot>(code);
  if (!answer || typeof answer.settings !== "object") {
    throw new Error(`the backend did not open the Yandex warehouse: ${JSON.stringify(answer)}`);
  }
  return answer;
}

/** Puts back the warehouse settings, weekly hours and today's closure `openYandexWarehouse` changed. */
export function restoreYandexWarehouse(snapshot: YandexWarehouseSnapshot): void {
  const code = [
    "import json",
    "from datetime import date, time",
    "from glowderma.delivery.models import DeliverySettings, WarehouseClosure, WarehouseHours",
    `snapshot = json.loads(${JSON.stringify(JSON.stringify(snapshot))})`,
    "DeliverySettings.objects.filter(pk=1).update(**snapshot['settings'])",
    "WarehouseHours.objects.all().delete()",
    "for weekday, opens, closes in snapshot['hours']:",
    "    WarehouseHours.objects.create(weekday=weekday, opens_at=time.fromisoformat(opens), closes_at=time.fromisoformat(closes))",
    "for day, opens, closes, note in snapshot['closures']:",
    "    WarehouseClosure.objects.update_or_create(date=date.fromisoformat(day), defaults={'opens_at': time.fromisoformat(opens) if opens else None, 'closes_at': time.fromisoformat(closes) if closes else None, 'note': note})",
    "print(json.dumps({'hours': WarehouseHours.objects.count()}))",
  ].join("\n");
  shellJson(code);
}

/**
 * The fake Yandex's scenario of one order (`Order.metadata.fake.yandex`,
 * INTERFACES-adapter): `offer_price` is the binding offer of the claims it
 * creates (equal to the checkout estimate → accepted at once; well above it
 * → `dispatch_review`).
 */
export interface FakeYandexScenario {
  offer_price?: number;
  statuses?: string[];
}

/** The checkout estimate and the fee the arranged order paid (so‘m), as the backend tests use. */
export const YANDEX_E2E_ESTIMATE = 20_000;
export const YANDEX_E2E_FEE = 22_000;

/**
 * A paid Yandex order ready for "Kuryer chaqirish", placed and paid through
 * the backend's own services (no API exists to place one for a test): the
 * first active customer with a +998 phone gets an `e2e Yandex` address with
 * a map pin, a stored Yandex quote (estimate 20 000, fee 22 000 so‘m) and an
 * order of one product through `commerce.services.create_order`
 * (`delivery_provider="yandex"`), paid through `mark_paid` with the fake
 * Click's ids — so `confirm_payment_effects` runs as after a real payment
 * (stage `awaiting_dispatch`, nothing sent to Yandex). Needs the warehouse
 * open (`openYandexWarehouse`). Returns the order id.
 */
export function createPaidYandexOrder(
  options: { method?: "standard" | "express"; fake?: FakeYandexScenario } = {},
): number {
  const method = options.method ?? "standard";
  const fake = options.fake ?? { offer_price: YANDEX_E2E_ESTIMATE };
  const code = [
    "import json",
    "from datetime import timedelta",
    "from decimal import Decimal",
    "from glowderma.accounts.models import Address, Customer",
    "from glowderma.catalog.models import Product",
    "from glowderma.commerce import services",
    "from glowderma.commerce.models import Order",
    "from glowderma.core import timeutils",
    "from glowderma.delivery.models import DeliveryQuote",
    "from glowderma.integrations.click import fake as fake_click",
    "from glowderma.payments import selectors as payment_selectors",
    `method = json.loads(${JSON.stringify(JSON.stringify(method))})`,
    `scenario = json.loads(${JSON.stringify(JSON.stringify(fake))})`,
    "customer = Customer.objects.filter(status='active', phone__startswith='+998').order_by('pk').first()",
    "product = Product.objects.filter(price__gt=0).order_by('pk').first()",
    "address = Address.objects.create(customer=customer, label='e2e Yandex', text='Toshkent, Chilonzor tumani, 9-kvartal, 12-uy (e2e Yandex)', latitude=Decimal('41.311081'), longitude=Decimal('69.240562'))",
    "now = timeutils.now()",
    `quote = DeliveryQuote.objects.create(customer=customer, address_id=address.pk, address_text=address.text, latitude=address.latitude, longitude=address.longitude, provider='yandex', method=method, carrier_price=${YANDEX_E2E_ESTIMATE}, customer_fee=${YANDEX_E2E_FEE}, weight_g=500, eta_from=now + timedelta(minutes=90), eta_to=now + timedelta(minutes=210), expires_at=now + timedelta(minutes=15))`,
    `order_id = services.create_order(customer.pk, [(product.pk, 1)], 'delivery', payment_provider='click', channel='web', delivery_fee=${YANDEX_E2E_FEE}, address_id=address.pk, metadata={'fake': {'yandex': scenario}}, enforce_stock=False, delivery_provider='yandex', delivery_method=method, delivery_quote_id=quote.pk)`,
    "DeliveryQuote.objects.filter(pk=quote.pk).update(used_at=now, order_id=order_id)",
    "pending = payment_selectors.active_payment(order_id, 'pending')",
    "services.mark_paid(order_id, pending.id, 'click', fake_click.transaction_id(order_id), raw={'click_paydoc_id': fake_click.paydoc_id(order_id)})",
    "order = Order.objects.get(pk=order_id)",
    "print(json.dumps({'id': order_id, 'status': order.status}))",
  ].join("\n");
  const answer = shellJson<{ id: number; status: string }>(code);
  if (!Number.isInteger(answer?.id) || answer.status !== "processing") {
    throw new Error(`the backend did not create a paid Yandex order: ${JSON.stringify(answer)}`);
  }
  return answer.id;
}

/**
 * A staff account that must set its own password at the next sign-in (DESIGN §E, the forced
 * change): created or updated to `password`, active, not a manager, `must_change_password` on, as
 * if a manager had just handed over a temporary password. Deleted with `deleteStaffAccounts`.
 */
export function ensureMustChangeStaffAccount(email: string, password: string): void {
  if (!email.startsWith("e2e")) throw new Error("only e2e accounts are created");
  const code = [
    "import json",
    "from glowderma.accounts.models import StaffUser",
    `email = json.loads(${JSON.stringify(JSON.stringify(email))})`,
    `password = json.loads(${JSON.stringify(JSON.stringify(password))})`,
    "user, _ = StaffUser.objects.get_or_create(email=email, defaults={'full_name': 'E2E majburiy'})",
    "user.is_active = True",
    "user.is_superuser = False",
    "user.is_manager = False",
    "user.must_change_password = True",
    "user.set_password(password)",
    "user.save()",
    "print(json.dumps({'id': user.pk, 'must_change': user.must_change_password}))",
  ].join("\n");
  const answer = shellJson<{ id: number; must_change: boolean }>(code);
  if (!answer.id || !answer.must_change) {
    throw new Error(`the backend did not prepare the account: ${JSON.stringify(answer)}`);
  }
}

/** Whether the e2e staff account `email` still has to set its own password. */
export function staffMustChangePassword(email: string): boolean {
  if (!email.startsWith("e2e")) throw new Error("only e2e accounts are read");
  const code = [
    "import json",
    "from glowderma.accounts.models import StaffUser",
    `email = json.loads(${JSON.stringify(JSON.stringify(email))})`,
    "print(json.dumps(StaffUser.objects.get(email=email).must_change_password))",
  ].join("\n");
  return shellJson<boolean>(code);
}

/**
 * A fresh single-use password link token of the e2e account `email` (`invite` or `reset`), the
 * raw value the e-mail would carry (`{ADMIN_PANEL_URL}/set-password?token=…`); earlier links of
 * the account are revoked. No e-mail is sent.
 */
export function issueStaffPasswordToken(
  email: string,
  purpose: "invite" | "reset" = "invite",
): string {
  if (!email.startsWith("e2e")) throw new Error("only e2e accounts get links");
  const code = [
    "import json",
    "from glowderma.accounts.models import StaffUser",
    "from glowderma.accounts.services import issue_password_token",
    `email = json.loads(${JSON.stringify(JSON.stringify(email))})`,
    `purpose = json.loads(${JSON.stringify(JSON.stringify(purpose))})`,
    "_, raw = issue_password_token(StaffUser.objects.get(email=email), purpose, actor=None)",
    "print(json.dumps(raw))",
  ].join("\n");
  return shellJson<string>(code);
}

/* --- AI assistant spec (test-only; INTERFACES-generation) --- */

/** Switches the AI assistant on or off (`AssistantSettings.enabled`); returns the previous value. */
export function setAssistantEnabled(enabled: boolean): boolean {
  const code = [
    "import json",
    "from glowderma.assistant.models import AssistantSettings",
    "row = AssistantSettings.objects.get(pk=1)",
    "before = row.enabled",
    `AssistantSettings.objects.filter(pk=1).update(enabled=${enabled ? "True" : "False"})`,
    "print(json.dumps(before))",
  ].join("\n");
  return shellJson<boolean>(code);
}

/**
 * Switches product scenes and AI scenes on or off (`SceneSettings.enabled` / `ai_enabled`, the
 * singleton row, created when missing); returns the previous values, for restoring them.
 */
export function setScenesEnabled(next: { enabled: boolean; aiEnabled: boolean }): {
  enabled: boolean;
  aiEnabled: boolean;
} {
  const flag = (value: boolean) => (value ? "True" : "False");
  const code = [
    "import json",
    "from glowderma.assistant.models import SceneSettings",
    "row, _ = SceneSettings.objects.get_or_create(pk=1)",
    "before = {'enabled': row.enabled, 'aiEnabled': row.ai_enabled}",
    `SceneSettings.objects.filter(pk=1).update(enabled=${flag(next.enabled)}, ai_enabled=${flag(next.aiEnabled)})`,
    "print(json.dumps(before))",
  ].join("\n");
  return shellJson<{ enabled: boolean; aiEnabled: boolean }>(code);
}

const AI_PRODUCT_FIELDS = ["uz", "ru", "en"].flatMap((l) => [
  `name_${l}`,
  `short_description_${l}`,
  `description_${l}`,
  `ingredients_${l}`,
  `usage_${l}`,
  `seo_title_${l}`,
  `seo_description_${l}`,
]);

/** The product's texts, SEO and photo alt texts, for `restoreProductContent`. */
export interface ProductContentSnapshot {
  product: Record<string, string>;
  images: Record<string, Record<string, string>>;
}

export function snapshotProductContent(id: number): ProductContentSnapshot {
  const code = [
    "import json",
    "from glowderma.catalog.models import Product, ProductImage",
    `p = Product.objects.get(pk=${Number(id)})`,
    `product = {f: getattr(p, f) for f in ${JSON.stringify(AI_PRODUCT_FIELDS)}}`,
    "images = {str(i.pk): {f: getattr(i, f) for f in ('alt_uz', 'alt_ru', 'alt_en')} for i in ProductImage.objects.filter(product=p)}",
    "print(json.dumps({'product': product, 'images': images}))",
  ].join("\n");
  return shellJson<ProductContentSnapshot>(code);
}

/** Puts a snapshot back and ends any job the run left active (no audit, test only). */
export function restoreProductContent(id: number, snapshot: ProductContentSnapshot): void {
  const code = [
    "import json",
    "from glowderma.assistant.models import GenerationJob",
    "from glowderma.catalog.models import Product, ProductImage",
    `snap = json.loads(${JSON.stringify(JSON.stringify(snapshot))})`,
    `Product.objects.filter(pk=${Number(id)}).update(**snap['product'])`,
    "for pk, alt in snap['images'].items(): ProductImage.objects.filter(pk=int(pk)).update(**alt)",
    `GenerationJob.objects.filter(product_id=${Number(id)}, state__in=['queued', 'running']).update(state='failed', error_code='server_error')`,
    "print(json.dumps(True))",
  ].join("\n");
  shellJson(code);
}

/** Changes one product column behind the editor's back (a concurrent edit). */
export function setProductColumn(id: number, column: string, value: string): void {
  if (!AI_PRODUCT_FIELDS.includes(column)) throw new Error(`unexpected column ${column}`);
  const code = [
    "import json",
    "from glowderma.catalog.models import Product",
    `value = json.loads(${JSON.stringify(JSON.stringify(value))})`,
    `print(json.dumps(Product.objects.filter(pk=${Number(id)}).update(${column}=value)))`,
  ].join("\n");
  shellJson(code);
}
