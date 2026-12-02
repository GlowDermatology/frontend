"use client";

import { useEffect, useRef, useState } from "react";

import { SearchInput } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import type { SegmentOption } from "@/data/segments";
import { customerDataCopy } from "@/domain/copy/customers";
import {
  CUSTOMER_SORTS,
  type CustomerListQuery,
  type CustomerSort,
  type CustomerStatus,
} from "@/domain/customer";
import { tagLabel, type CustomerTag } from "@/domain/customer-crm";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { useListNavigation } from "../shared/list-transition";
import { customersCopy } from "./copy";
import { customerCrmCopy } from "./crm-copy";
import { customerListHref, hasActiveCustomerFilters } from "./query";

type All = "all";

interface CustomersToolbarProps {
  query: CustomerListQuery;
  /** Every customer group, for the group filter. */
  groups: ReadonlyArray<SegmentOption>;
  /** Every customer tag, for the tag filter (`?tag=<slug>`). */
  tags: ReadonlyArray<CustomerTag>;
}

/**
 * Filters of the customers list (contract §2.6): the search (name, or ≥ 3
 * digits of the phone) is debounced; every change is a URL navigation inside
 * the list transition, so the rows dim instead of flashing a skeleton.
 */
export function CustomersToolbar({ query, groups, tags }: CustomersToolbarProps) {
  const t = useCopy(customersCopy).toolbar;
  const tagWords = useCopy(customerCrmCopy).toolbar;
  const locale = useAdminLocale();
  const domain = useCopy(customerDataCopy);
  const { navigate } = useListNavigation();
  const [search, setSearch] = useState(query.q ?? "");
  const lastSubmitted = useRef(query.q ?? "");

  useEffect(() => {
    const term = search.trim();
    if (term === lastSubmitted.current) return;
    const timer = window.setTimeout(() => {
      lastSubmitted.current = term;
      navigate(customerListHref({ ...query, q: term || undefined, page: 1 }));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search, query, navigate]);

  const update = (patch: Partial<CustomerListQuery>) =>
    navigate(customerListHref({ ...query, ...patch, page: 1 }));

  // A group id from the URL that the options do not list (deleted, or the read failed) stays
  // choosable as "#id", so the trigger never shows a blank value.
  const groupOptions = [
    { value: "all", label: t.all },
    ...groups.map((group) => ({ value: group.id, label: group.name })),
    ...(query.group && !groups.some((group) => group.id === query.group)
      ? [{ value: query.group, label: `#${query.group}` }]
      : []),
  ];

  // Same for a `?tag=` slug the list does not know (deleted, or the read failed).
  const tagOptions = [
    { value: "all", label: t.all },
    ...tags.map((tag) => ({ value: tag.slug, label: tagLabel(tag, locale) })),
    ...(query.tag && !tags.some((tag) => tag.slug === query.tag)
      ? [{ value: query.tag, label: query.tag }]
      : []),
  ];

  return (
    <div className="flex flex-wrap items-center gap-2.5 border-b border-line p-4">
      <SearchInput
        label={t.search}
        placeholder={t.searchPlaceholder}
        value={search}
        maxLength={64}
        onChange={(event) => setSearch(event.target.value)}
        wrapperClassName="max-w-[320px] flex-[1_1_240px] gap-2 bg-transparent px-3"
      />
      <Select<CustomerStatus | All>
        variant="filter"
        aria-label={t.status}
        prefix={`${t.status}:`}
        value={query.status ?? "all"}
        onValueChange={(value) => update({ status: value === "all" ? undefined : value })}
        options={[
          { value: "all", label: t.all },
          { value: "active", label: domain.status.active },
          { value: "deleted", label: domain.status.deleted },
        ]}
      />
      <Select<string>
        variant="filter"
        aria-label={t.group}
        prefix={`${t.group}:`}
        value={query.group ?? "all"}
        onValueChange={(value) => update({ group: value === "all" ? undefined : value })}
        options={groupOptions}
        className="max-w-[300px]"
      />
      <Select<string>
        variant="filter"
        aria-label={tagWords.tag}
        prefix={`${tagWords.tag}:`}
        value={query.tag ?? "all"}
        onValueChange={(value) => update({ tag: value === "all" ? undefined : value })}
        options={tagOptions}
        className="max-w-[300px]"
      />
      <Select<CustomerSort>
        variant="filter"
        aria-label={t.sort}
        prefix={`${t.sort}:`}
        value={query.sort}
        onValueChange={(value) => update({ sort: value })}
        options={CUSTOMER_SORTS.map((sort) => ({ value: sort, label: domain.sort[sort] }))}
      />
      {hasActiveCustomerFilters(query) && (
        <button
          type="button"
          onClick={() => {
            setSearch("");
            lastSubmitted.current = "";
            navigate(customerListHref({ sort: query.sort, pageSize: query.pageSize }));
          }}
          className="inline-flex h-11 items-center gap-2 rounded-md px-3.5 text-label font-bold whitespace-nowrap text-ink transition-colors duration-150 hover:bg-gold-soft"
        >
          <Icon name="close" size={18} />
          {t.clear}
        </button>
      )}
    </div>
  );
}
