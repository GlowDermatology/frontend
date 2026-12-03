"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, TextInput } from "@/components/ui/field";
import { FormErrorSummary } from "@/components/ui/form-errors";
import { Icon } from "@/components/ui/icon";
import { MapPinPicker } from "@/components/ui/map-pin-picker";
import { PhoneInput } from "@/components/ui/phone-input";
import { Switch } from "@/components/ui/switch";
import { useUnsavedGuard } from "@/components/ui/leave-guard";
import { useToast } from "@/components/ui/toast";
import { locationFormValues } from "@/data/api/mappers/clinic";
import { saveClinic } from "@/data/clinic.actions";
import { clinicSchemas } from "@/data/clinic.schema";
import {
  LOCATION_ADDRESS_MAX,
  LOCATION_DIRECTIONS_MAX,
  SERVICE_NAME_MAX,
  type ClinicLocation,
} from "@/domain/clinic";
import { toPin } from "@/domain/geo-pin";
import { useErrorReveal } from "@/lib/forms/reveal";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";
import { useLocalized } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { partitionFieldErrors } from "../shared/field-errors";
import { useIdempotencyKey } from "../shared/idempotency";
import { specialistsCopy, type SpecialistsCopy } from "./copy";
import { errorItems, issuesToErrors } from "./form-kit";
import { LANGUAGES } from "./profile-fields";

const TEXT_FIELDS = {
  name: SERVICE_NAME_MAX,
  address: LOCATION_ADDRESS_MAX,
  directions: LOCATION_DIRECTIONS_MAX,
};
const FORM_FIELDS = [
  ...Object.keys(TEXT_FIELDS).flatMap((field) =>
    LANGUAGES.map((language) => `${field}.${language}`),
  ),
  "phone",
  "pin",
  "isActive",
];
const ACTION_FIELDS = [...FORM_FIELDS, "latitude", "longitude"];

export function locationFieldLabel(name: string, copy: SpecialistsCopy): string | undefined {
  const t = copy.location;
  const [field, language] = name.split(".");
  if (field && field in TEXT_FIELDS && language && language in copy.profile.language) {
    return copy.profile.inLanguage(
      t[field as keyof typeof TEXT_FIELDS],
      copy.profile.language[language as keyof typeof copy.profile.language],
    );
  }
  const labels: Record<string, string> = {
    phone: t.phone,
    pin: t.mapTitle,
    isActive: t.active,
  };
  return labels[name];
}

export function ClinicDialog({
  location,
  onClose,
  onSaved,
}: {
  location: ClinicLocation | null;
  onClose: () => void;
  onSaved: (clinic: ClinicLocation) => void;
}) {
  const copy = useCopy(specialistsCopy);
  const locale = useAdminLocale();
  const t = copy.location;
  const schemas = useLocalized(clinicSchemas);
  const toast = useToast();
  const [baseline] = useState(() => locationFormValues(location));
  const [values, setValues] = useState(baseline);
  const { latitude, longitude } = values;
  const pin = useMemo(() => toPin(latitude, longitude), [latitude, longitude]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const idempotency = useIdempotencyKey();
  const formRef = useRef<HTMLFormElement>(null);
  const reveal = useErrorReveal(formRef);
  const { latitude: latitudeError, longitude: longitudeError, ...otherErrors } = errors;
  const pinError = latitudeError ?? longitudeError;
  const summary = errorItems(
    pinError ? { ...otherErrors, pin: pinError } : otherErrors,
    (name) => locationFieldLabel(name, copy),
    FORM_FIELDS,
  );
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline);
  useUnsavedGuard(dirty && !busy);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (inFlight.current) return;
    const local = schemas.location.safeParse(values);
    if (!local.success) {
      setErrors(issuesToErrors(local.error));
      setFormError(null);
      reveal();
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setErrors({});
    setFormError(null);
    const result = idempotency.settle(
      await runAction((csrf) =>
        saveClinic(
          location?.id ?? null,
          local.data,
          location ? baseline : null,
          idempotency.key,
          csrf,
        ),
      ),
    );
    inFlight.current = false;
    setBusy(false);
    if (!result.ok) {
      const split = partitionFieldErrors(result, ACTION_FIELDS);
      setErrors(split.fieldErrors);
      setFormError(split.formError);
      toast({
        tone: "danger",
        title: copy.saveFailed,
        description: split.formError ?? result.error,
      });
      reveal();
      return;
    }
    toast({ tone: "success", title: location ? t.saved : t.created });
    onSaved(result.data);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      title={location ? t.edit : t.add}
      description={t.details}
      className="max-w-[740px]"
    >
      <form ref={formRef} noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
        <FormErrorSummary errors={summary} onSelect={(name) => reveal({ name })} />
        <div className="grid gap-4 md:grid-cols-3">
          {(Object.keys(TEXT_FIELDS) as Array<keyof typeof TEXT_FIELDS>).flatMap((field) =>
            LANGUAGES.map((language) => {
              const name = `${field}.${language}`;
              return (
                <Field
                  key={name}
                  name={name}
                  label={locationFieldLabel(name, copy)}
                  error={errors[name]}
                >
                  {(control) => (
                    <TextInput
                      {...control}
                      name={name}
                      autoComplete="off"
                      maxLength={TEXT_FIELDS[field]}
                      required={language === "uz" && field !== "directions"}
                      value={values[field][language]}
                      onChange={(event) => {
                        const value = event.target.value;
                        setValues((current) => ({
                          ...current,
                          [field]: { ...current[field], [language]: value },
                        }));
                      }}
                    />
                  )}
                </Field>
              );
            }),
          )}
          <Field label={t.phone} name="phone" error={errors.phone}>
            {(control) => (
              <PhoneInput
                {...control}
                name="phone"
                value={values.phone}
                onValueChange={(phone) => setValues((current) => ({ ...current, phone }))}
              />
            )}
          </Field>
        </div>
        <MapPinPicker
          locale={locale}
          title={t.mapTitle}
          hint={t.mapHint}
          markerLabel={t.mapTitle}
          value={pin}
          fieldName="pin"
          error={pinError}
          scrollWheelZoom={false}
          onChange={(point) =>
            setValues((current) => ({
              ...current,
              latitude: point?.latitude ?? null,
              longitude: point?.longitude ?? null,
            }))
          }
        />
        <Field label={t.active} name="isActive" error={errors.isActive}>
          {(control) => (
            <Switch
              {...control}
              aria-label={t.active}
              checked={values.isActive}
              onCheckedChange={(isActive) => setValues((current) => ({ ...current, isActive }))}
            />
          )}
        </Field>
        {formError && (
          <p
            role="alert"
            className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
          >
            <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
            {formError}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {copy.cancel}
          </Button>
          <Button
            type="submit"
            busy={busy}
            disabledReason={!busy && !dirty && location !== null && t.noChanges}
          >
            <Icon name="check" size={18} />
            {busy ? copy.saving : copy.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
