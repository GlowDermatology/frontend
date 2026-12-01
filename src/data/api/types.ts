/**
 * Named aliases over the generated OpenAPI types (`npm run gen:api`), so the
 * auth code and the mappers never spell `components["schemas"][...]`.
 */
import type { components } from "./schema";

export type Schemas = components["schemas"];

/** The session answer of `auth/login/`, `auth/oauth/{provider}/` and `auth/mfa/verify/`. */
export type LoginResponse = Schemas["LoginResponse"];
/**
 * `POST auth/login/` and `auth/oauth/{provider}/` 200: a session, or — with the admin panel MFA on —
 * the `MfaChallenge` for `auth/mfa/verify/` (tell them apart with `isMfaChallengeAnswer`).
 */
export type AdminLoginResult = Schemas["AdminLoginResult"];
/** `POST auth/refresh/` 200. */
export type AccessResponse = Schemas["Access"];
/** `GET auth/me/` and `LoginResponse.user`. */
export type Me = Schemas["Me"];
/** Every non-2xx body (contract §1.6). */
export type ErrorEnvelope = Schemas["ErrorEnvelope"];
export type ErrorItem = Schemas["ErrorItem"];

export type LoginRequest = Schemas["LoginRequest"];
export type RefreshRequest = Schemas["RefreshRequest"];
export type LogoutRequest = Schemas["LogoutRequest"];
export type ChangePasswordRequest = Schemas["ChangePasswordRequest"];
/** Body of `POST auth/oauth/{provider}/` and `…/link/` (contract §2.1, M0b). */
export type OAuthCallbackRequest = Schemas["OAuthCallbackRequest"];
export type SocialProvider = Schemas["SocialProviderEnum"];

/* --- Catalog (contract §2.3–§2.5, §2.14) --- */

export type ApiProduct = Schemas["Product"];
export type ApiProductImage = Schemas["ProductImage"];
export type ApiProductTexts = Schemas["ProductTexts"];
export type ApiProductStats = Schemas["ProductStats"];
export type ApiLastChange = Schemas["LastChange"];
export type ApiProductWrite = Schemas["ProductWriteRequest"];
/**
 * `PATCH products/{id}/`. The generated schema reuses the create shape for
 * `texts` (`uz.name` required), but the server merges `texts` at leaf level
 * (contract §2.3), so a patch carries only the changed leaves.
 */
export type ApiProductPatch = Omit<Partial<Schemas["PatchedProductPatchRequest"]>, "texts"> & {
  texts?: Partial<Record<"uz" | "ru" | "en", Schemas["ProductTextRequest"]>>;
};
export type ApiPaginatedProducts = Schemas["PaginatedProductList"];
export type ApiImagesResponse = Schemas["ImagesResponse"];
/** `PUT …/images/{image_id}/renditions/` per shape: `[x, y, w, h]`, `"auto"` or `null` (left out: kept). */
export type ApiImageRenditionsPut = Partial<
  Record<
    keyof Schemas["ImageRenditionsPutRequest"],
    [number, number, number, number] | "auto" | null
  >
>;

export type ApiCategory = Schemas["Category"];
export type ApiCategoryWrite = Schemas["CategoryWriteRequest"];
export type ApiCategoryPatch = Partial<Schemas["PatchedCategoryPatchRequest"]>;
export type ApiPaginatedCategories = Schemas["PaginatedCategoryList"];
export type ApiCategoryResults = Schemas["CategoryResults"];

/* Brands, skin types and concerns share one shape (backend B2): the brand schemas stand for all three. */
export type ApiAttribute = Schemas["Brand"];
export type ApiAttributeWrite = Schemas["BrandWriteRequest"];
export type ApiAttributePatch = Partial<Schemas["PatchedBrandPatchRequest"]>;
export type ApiPaginatedAttributes = Schemas["PaginatedBrandList"];
export type ApiAttributeResults = Schemas["BrandResults"];

export type ApiBanner = Schemas["Banner"];
export type ApiBannerLink = Schemas["BannerLink"];
/** `PATCH banners/{id}/` (JSON): changed fields only; `title` merges at leaf level like product texts. */
export type ApiBannerPatch = Omit<Partial<Schemas["PatchedBannerPatchRequest"]>, "title"> & {
  title?: Partial<Schemas["BannerTitlePatchRequest"]>;
};
export type ApiPaginatedBanners = Schemas["PaginatedBannerList"];
export type ApiBannerResults = Schemas["BannerResults"];

export type ApiJob = Schemas["Job"];
export type ApiJobState = Schemas["JobStateEnum"];
export type ApiBillzImportRequest = Partial<Schemas["BillzImportRequest"]>;

/* --- AI assistant (contract §2.19) --- */
export type ApiAssistantStatus = Schemas["AssistantStatus"];
export type ApiAssistantStart = Schemas["AssistantStart"];
export type ApiAssistantJob = Schemas["AssistantJob"];
export type ApiAssistantSuggestion = Schemas["AssistantSuggestion"];
export type ApiAssistantJobCreate = Partial<Schemas["AssistantJobCreateRequest"]>;
export type ApiAssistantAccept = Schemas["AssistantAcceptRequest"];
export type ApiAssistantAcceptResult = Schemas["AssistantAcceptResult"];

/* --- Appointments (contract §2.9) --- */

export type ApiAppointmentClinic = Schemas["AppointmentClinic"];
export type ApiDaySchedule = Schemas["DaySchedule"];
export type ApiSpecialistDay = Schemas["SpecialistDay"];
export type ApiDayBlock = Schemas["DayBlock"];
export type ApiAppointmentItem = Schemas["AppointmentItem"];
export type ApiPendingSummary = Schemas["PendingSummary"];
export type ApiAppointmentsMeta = Schemas["AppointmentsMeta"];
/** `GET appointments/range/` (week and month boards). */
export type ApiAppointmentRange = Schemas["AppointmentRange"];
export type ApiRangeDay = Schemas["RangeDay"];
export type ApiRangeSchedule = Schemas["RangeSchedule"];
export type ApiBookingSpecialist = Schemas["BookingSpecialist"];
export type ApiAppointmentCreate = Schemas["AppointmentCreateRequest"];
export type ApiAppointmentReschedule = Schemas["AppointmentRescheduleRequest"];
export type ApiAppointmentCancel = Partial<Schemas["AppointmentCancelRequest"]>;

/* --- Notifications, templates, segments (contract §2.8) --- */

export type ApiNotificationRecord = Schemas["NotificationRecord"];
export type ApiNotificationState = Schemas["NotificationStateEnum"];
export type ApiCampaignTest = Schemas["CampaignTest"];
export type ApiPaginatedNotifications = Schemas["PaginatedNotificationRecordList"];
export type ApiNotificationMeta = Schemas["NotificationMeta"];
export type ApiTestDevice = Schemas["TestDevice"];
export type ApiTestDeviceCreate = Schemas["TestDeviceCreateRequest"];
export type ApiCampaignTestRequest = Schemas["SendTestInputRequest"];
export type ApiApproveRequest = Schemas["ApproveInputRequest"];
export type ApiStatusTemplate = Schemas["StatusTemplate"];
export type ApiTemplateStatus = Schemas["TemplateStatusEnum"];
export type ApiTemplateUpdate = Schemas["TemplateUpdateRequest"];
export type ApiSegment = Schemas["Segment"];
export type ApiSegmentRules = Schemas["SegmentRules"];
export type ApiSegmentWrite = Schemas["SegmentWriteRequest"];
export type ApiSegmentPatch = Partial<Schemas["PatchedSegmentWriteRequest"]>;
export type ApiPaginatedSegments = Schemas["PaginatedSegmentList"];
export type ApiCustomerListItem = Schemas["CustomerListItem"];
export type ApiPaginatedCustomers = Schemas["PaginatedCustomerListItemList"];

/* --- Shell: audit log, nav counts (contract §2.10, §2.13) --- */

export type ApiAuditEntry = Schemas["AuditEntry"];
export type ApiPaginatedAuditLog = Schemas["PaginatedAuditEntryList"];
export type ApiAuditFacets = Schemas["AuditFacets"];
export type ApiNavCounts = Schemas["NavCounts"];
export type ApiActor = Schemas["Actor"];

/* --- Customers, cashback policy and the staff directory (F2c: contract §2.6, §2.7, §2.16) --- */

export type ApiCustomerCard = Schemas["CustomerCard"];
export type ApiCustomerTier = Schemas["CustomerTier"];
export type ApiLedgerEntry = Schemas["LedgerEntry"];
export type ApiPurchase = Schemas["Purchase"];
export type ApiCustomerOrdering = NonNullable<
  NonNullable<
    import("./schema").operations["admin_customers_list"]["parameters"]["query"]
  >["ordering"]
>;
export type ApiCustomerSession = Schemas["AdminCustomerSession"];
export type ApiPaginatedCustomerSessions = Schemas["PaginatedAdminCustomerSessionList"];
export type ApiCashbackAdjustmentRequest = Schemas["CashbackAdjustmentRequest"];
export type ApiCashbackAdjustmentResult = Schemas["CashbackAdjustmentResult"];
export type ApiCashbackPolicy = Schemas["CashbackPolicy"];
export type ApiPolicyVersion = Schemas["PolicyVersion"];
export type ApiPolicyVersionCreate = Schemas["PolicyVersionCreateRequest"];
export type ApiPolicyVersionCreated = Schemas["PolicyVersionCreated"];
export type ApiTierWarning = Schemas["TierWarning"];
/** `POST segments/{id}/members/`: either list or both (contract §2.8). */
export type ApiSegmentMembersInput = Schemas["SegmentMembersInputRequest"];
export type ApiStaffListItem = Schemas["StaffListItem"];
export type ApiStaffMember = Schemas["StaffMember"];
export type ApiStaffCredentials = Schemas["StaffCredentials"];
/** `POST specialists/invite/` 201: the account, its credentials and the new draft profile. */
export type ApiSpecialistInviteCredentials = Schemas["SpecialistInviteCredentials"];
export type ApiSpecialistInvite = Schemas["WorkforceInviteRequest"];
/** `POST staff/{id}/specialist-role/` body and 200. */
export type ApiSpecialistRoleChange = Schemas["SpecialistRoleChangeRequest"];
export type ApiSpecialistRoleChangeResult = Schemas["SpecialistRoleChangeResult"];
export type ApiStaffCreate = Schemas["StaffCreateRequest"];
export type ApiStaffPatch = Partial<Schemas["PatchedStaffUpdateRequest"]>;
export type ApiPaginatedStaff = Schemas["PaginatedStaffListItemList"];
export type ApiStaffInvite = Schemas["StaffInvite"];
export type ApiStaffResetPassword = Schemas["StaffResetPasswordRequest"];
/** `POST staff/{id}/send-password-link/` 200. */
export type ApiStaffLinkSent = Schemas["StaffLinkSent"];
/** `POST auth/password-link/` 200 (the caller's own link). */
export type ApiOwnPasswordLink = Schemas["OwnPasswordLink"];
/** `POST auth/password-token/check/` 200. */
export type ApiPasswordTokenInfo = Schemas["PasswordTokenInfo"];
export type ApiPasswordTokenSet = Schemas["PasswordTokenSetRequest"];

/* --- Orders, payments, dashboard (contract §2.2, §2.10, §2.12) — F2d --- */

/**
 * openapi-typescript turns the `allOf: [Shipment]` of the order shapes into
 * `Omit<Shipment, "state">`, which drops the discriminant; the payload is the
 * plain `Shipment` union (contract §2.2), so it is restored here.
 */
export type ApiShipment = Schemas["Shipment"];
export type ApiOrderSummary = Omit<Schemas["OrderSummary"], "shipment"> & {
  shipment: ApiShipment;
};
export type ApiOrderDetail = Omit<Schemas["OrderDetail"], "shipment"> & { shipment: ApiShipment };
export type ApiPaginatedOrders = Omit<Schemas["PaginatedOrderSummaryList"], "results"> & {
  results: ApiOrderSummary[];
};
export type ApiStatusCounts = Schemas["StatusCounts"];
export type ApiOrderEvent = Schemas["OrderEvent"];
export type ApiOrderEventType = Schemas["OrderEventTypeEnum"];
export type ApiOrderItem = Schemas["OrderItem"];
export type ApiOrderCashback = Schemas["OrderCashback"];
export type ApiCashbackHold = Schemas["CashbackHold"];
export type ApiRefund = Schemas["Refund"];
export type ApiRefundState = Schemas["RefundStateEnum"];
export type ApiCancelOrder = Schemas["CancelOrderRequest"];
export type ApiTransition = Schemas["TransitionRequest"];
export type ApiPayment = Schemas["Payment"];
export type ApiPaginatedPayments = Schemas["PaginatedPaymentList"];
/**
 * `POST payments/{id}/refunds/{refund_id}/resolve/`: only these two states
 * are accepted; `manual_payout` closes a failed Click refund Click still
 * reports paid (M2, §7 item 18; ignored for other refunds).
 */
export type ApiResolveRefund = Omit<Schemas["ResolveRefundRequest"], "state" | "manual_payout"> & {
  state: "succeeded" | "failed";
  manual_payout?: boolean;
};
export type ApiDashboard = Schemas["Dashboard"];
export type ApiDashboardBucket = Schemas["DashboardBucket"];
export type ApiDashboardRange = Schemas["DashboardRangeEnum"];

/* --- Specialists, services, schedules, the clinic (contract §2.17, gap FND-1) --- */

export type ApiClinicSpecialist = Schemas["ClinicSpecialist"];
export type ApiPaginatedSpecialists = Schemas["PaginatedClinicSpecialistList"];
type I18nPartial = Partial<Record<"uz" | "ru" | "en", string>>;
/** `PATCH specialists/{id}/`: every field optional (the generated type marks the defaulted booleans required). */
export type ApiSpecialistPatch = Omit<
  Partial<Schemas["PatchedClinicSpecialistPatchRequest"]>,
  "qualifications" | "bio"
> & { qualifications?: I18nPartial; bio?: I18nPartial };
/**
 * `PATCH specialist/profile/` (the specialist's own profile): every profile field but the clinics
 * and the site order, which stay with staff; texts merge leaf by leaf.
 */
export type ApiOwnProfilePatch = Omit<
  Partial<Schemas["PatchedOwnProfileRequest"]>,
  "qualifications" | "bio"
> & { qualifications?: I18nPartial; bio?: I18nPartial };
/** `GET|PATCH specialist/profile/`: the own profile plus the assigned clinics (primary first). */
export type ApiSpecialistOwnProfile = Schemas["SpecialistOwnProfile"];
/** `GET specialist/availability/`. */
export type ApiSpecialistAvailability = Schemas["SpecialistAvailability"];
export type ApiWorkingWeekWrite = Schemas["WorkingWeekRequest"];
export type ApiHoursOverride = Schemas["HoursOverride"];
export type ApiPaginatedOverrides = Schemas["PaginatedHoursOverrideList"];
export type ApiOverrideWrite = Schemas["HoursOverrideCreateRequest"];
export type ApiBlockedPeriod = Schemas["BlockedPeriod"];
export type ApiPaginatedBlocks = Schemas["PaginatedBlockedPeriodList"];
export type ApiBlockWrite = Schemas["BlockedPeriodCreateRequest"];
/** One specialist's own service (`ClinicSpecialist.services`). */
export type ApiClinicService = Schemas["ClinicService"];
/** `POST specialists/{id}/services/` and `POST specialist/services/`. */
export type ApiClinicServiceWrite = Schemas["ClinicServiceWriteRequest"];
/** `PATCH …/services/{id}/`: changed fields only; the texts merge leaf by leaf. */
export type ApiClinicServicePatch = Omit<
  Partial<Schemas["PatchedClinicServiceWriteRequest"]>,
  "name" | "short_name" | "description"
> & { name?: I18nPartial; short_name?: I18nPartial; description?: I18nPartial };
export type ApiClinicLocation = Schemas["ClinicLocation"];
export type ApiClinicLocations = Schemas["ClinicLocations"];
export type ApiLocationPatch = Omit<
  Partial<Schemas["PatchedClinicLocationPatchRequest"]>,
  "name" | "address" | "directions"
> & { name?: I18nPartial; address?: I18nPartial; directions?: I18nPartial };
export type ApiConflicts = { results: ApiAppointmentItem[] };

/* --- The specialist's own appointments board (`specialist/appointments/…`) --- */

/** The admin item without the customer's e-mail, plus `customer_note` and `allowed_actions`. */
export type ApiSpecialistAppointmentItem = Schemas["SpecialistAppointmentItem"];
export type ApiSpecialistAppointmentDay = Schemas["SpecialistAppointmentDay"];
export type ApiSpecialistAppointmentRange = Schemas["SpecialistAppointmentRange"];
export type ApiSpecialistAppointmentCreate = Schemas["SpecialistAppointmentCreateRequest"];
export type ApiSpecialistReschedule = Schemas["SpecialistRescheduleRequest"];
export type ApiSpecialistConflicts = Schemas["SpecialistConflicts"];

/* --- Yandex Delivery: carrier view, exception queue, dispatch switch (plan §3.9, §3.10) --- */

export type ApiOrderDelivery = Schemas["OrderDelivery"];
export type ApiDeliveryIssueRef = Schemas["DeliveryIssueRef"];
export type ApiDeliveryIssue = Schemas["DeliveryIssue"];
export type ApiPaginatedDeliveryIssues = Schemas["PaginatedDeliveryIssueList"];
export type ApiDashboardFulfilment = Schemas["DashboardFulfilment"];
export type ApiSuspension = Schemas["Suspension"];
export type ApiSuspensionBody = Schemas["SuspensionBodyRequest"];
/** `POST orders/{id}/issues/`: staff may open only `incident`. */
export type ApiOpenIssue = Omit<Schemas["OpenIssueRequest"], "kind"> & { kind: "incident" };
export type ApiResolveIssue = Schemas["ResolveIssueRequest"];
/** `POST orders/{id}/dispatch/` (plan §3.6): staff checked the parcel and weighed it. */
export type ApiDispatchRequest = Schemas["DispatchRequest"];
/** `POST orders/{id}/confirm-return/` (plan §3.8): the parcel is back at the warehouse. */
export type ApiConfirmReturn = Schemas["ConfirmReturnRequest"];
export type ApiDeliveryIssuesQuery = NonNullable<
  import("./schema").operations["admin_delivery_issues_list"]["parameters"]["query"]
>;

/* Product scenes (admin contract §2.20, backend f39170f) */
export type ApiSceneStatus = Schemas["SceneStatus"];
export type ApiSceneTemplates = Schemas["SceneTemplates"];
export type ApiHomeSections = Schemas["HomeSections"];
export type ApiHomeSection = Schemas["HomeSection"];
export type ApiHomeSectionItem = Schemas["HomeSectionItem"];
/* Hero slides (admin contract §2.22) */
export type ApiHeroSlide = Schemas["HeroSlide"];
export type ApiHeroSlides = Schemas["HeroSlides"];
export type ApiHeroContent = Schemas["HeroContent"];
export type ApiHeroSlideProduct = Schemas["HeroSlideProduct"];
export type ApiHeroSlideCreate = Schemas["HeroSlideCreateRequest"];
export type ApiHeroSlidePatch = Schemas["PatchedHeroSlidePatchRequest"];
export type ApiHeroTextCreate = Schemas["HeroTextCreateRequest"];
export type ApiHeroTextStart = Schemas["HeroTextStart"];
export type ApiHeroPictureCreate = Schemas["HeroPictureCreateRequest"];
export type ApiHeroPictureUseResult = Schemas["HeroPictureUseResponse"];
export type ApiSceneTemplate = Schemas["SceneTemplate"];
export type ApiSceneJob = Schemas["SceneJob"];
export type ApiSceneJobCreate = Schemas["SceneJobCreateRequest"];
export type ApiSceneAccept = Schemas["SceneAcceptRequest"];
export type ApiSceneAcceptResult = Schemas["SceneAcceptResponse"];
export type ApiSceneTemplateSave = Schemas["SceneTemplateSaveRequest"];
/* Banner images (admin contract §2.20.8, backend 75015f8) */
export type ApiBannerImageCreate = Schemas["BannerImageCreateRequest"];
export type ApiBannerImageUse = Schemas["BannerImageUseRequest"];
export type ApiBannerImageUseResult = Schemas["BannerImageUseResponse"];

export type ApiBulkResult = Schemas["BulkResult"];
export type ApiBulkItemResult = Schemas["BulkItemResult"];
export type ApiBulkStatusRequest = Schemas["BulkStatusRequest"];
export type ApiProductBulkRequest = Schemas["ProductBulkRequest"];

/* --- Live shell: activity feed and palette search (B5 `admin-ops-insights`) ---
 * Local until the backend schema with `admin_activity` / `admin_search` is committed; then switch
 * both aliases to `Schemas["…"]` (see `data/admin-activity.ts`, `data/admin-search.ts`). */

export interface ApiAdminActivity {
  orders_processing: number;
  appointments_pending: number;
  delivery_issues_open: number;
  latest_order: {
    id: number;
    created_at: string;
    total: number | string;
    customer_name: string;
  } | null;
  latest_appointment: {
    id: number;
    created_at: string;
    start: string;
    specialist_name: string;
    customer_name: string;
  } | null;
  new_orders: number;
  new_appointments: number;
  generated_at: string;
}

export interface ApiAdminSearch {
  orders: Array<{
    id: number;
    status: string;
    total: number | string;
    customer_name: string;
    created_at: string;
  }>;
  customers: Array<{
    id: number | string;
    name: string;
    phone_masked: string;
    orders_count?: number | null;
  }>;
  products: Array<{
    id: number | string;
    name: string;
    sku: string;
    price: number | string;
    main_image_thumbnail_url: string | null;
    status: string;
  }>;
  specialists: Array<{ id: number | string; name: string; slug: string }>;
}
