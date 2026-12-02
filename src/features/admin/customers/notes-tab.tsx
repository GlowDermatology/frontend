"use client";

import { useEffect, useReducer, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogCancel } from "@/components/ui/dialog";
import { Field, TextArea } from "@/components/ui/field";
import { Icon } from "@/components/ui/icon";
import { useUnsavedGuard } from "@/components/ui/leave-guard";
import { useToast } from "@/components/ui/toast";
import {
  createCustomerNote,
  deleteCustomerNote,
  loadCustomerNotes,
  updateCustomerNote,
} from "@/data/customer-crm.actions";
import {
  canEditNote,
  NOTE_MAX,
  noteEdited,
  noteProblem,
  notesReducer,
  type CustomerNote,
} from "@/domain/customer-crm";
import { useCopy } from "@/lib/i18n/admin-context";
import { useFormat } from "@/lib/i18n/admin-hooks";

import { runAction } from "../shared/action-client";
import { customerCrmCopy } from "./crm-copy";

interface Meta {
  page: number;
  pageCount: number;
}

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready" };

/**
 * The customer's notes, newest first (`customers/{id}/notes/`, pages of 20): an add box with a
 * 2000-character counter, then the timeline with the author and the time since. Staff edit or
 * delete a note when the server says they may (`can_edit`: their own, or any for a manager); for
 * the others the buttons say why they are off. An unsent draft or an edit in progress is guarded
 * against leaving the page. Every refusal is shown (the add box, the note, a toast).
 */
export function NotesTab({ customerId, now }: { customerId: string; now: string }) {
  const t = useCopy(customerCrmCopy).notes;
  const fmt = useFormat();
  const toast = useToast();
  const [notes, dispatch] = useReducer(notesReducer, []);
  const [meta, setMeta] = useState<Meta>({ page: 1, pageCount: 1 });
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [paging, setPaging] = useState(false);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: number; text: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CustomerNote | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    void runAction((csrf) => loadCustomerNotes(customerId, 1, csrf)).then((result) => {
      if (cancelled) return;
      if (!result.ok) return setLoad({ status: "error", message: result.error });
      dispatch({ type: "replace", notes: result.data.items });
      setMeta({ page: result.data.page, pageCount: result.data.pageCount });
      setLoad({ status: "ready" });
    });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  const original = editing ? notes.find((note) => note.id === editing.id) : undefined;
  const editDirty = editing !== null && original !== undefined && editing.text !== original.body;
  useUnsavedGuard((draft.trim().length > 0 && !adding) || (editDirty && !savingEdit));

  const goTo = async (target: number) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPaging(true);
    const result = await runAction((csrf) => loadCustomerNotes(customerId, target, csrf));
    inFlight.current = false;
    setPaging(false);
    if (!result.ok) {
      toast({ tone: "danger", title: t.loadFailed, description: result.error });
      return;
    }
    dispatch({ type: "replace", notes: result.data.items });
    setMeta({ page: result.data.page, pageCount: result.data.pageCount });
    setEditing(null);
  };

  const problem = noteProblem(draft);
  const addBlocked =
    problem === "empty"
      ? t.blockedEmpty
      : problem === "tooLong"
        ? t.blockedTooLong(NOTE_MAX)
        : false;

  const add = async () => {
    if (adding || problem) return;
    setAdding(true);
    setAddError(null);
    const result = await runAction((csrf) => createCustomerNote(customerId, draft, csrf));
    setAdding(false);
    if (!result.ok) {
      setAddError(result.fieldErrors?.body ?? result.error);
      toast({ tone: "danger", title: t.failed, description: result.error });
      return;
    }
    setDraft("");
    if (meta.page === 1) dispatch({ type: "added", note: result.data });
    else await goTo(1);
    toast({ tone: "success", title: t.added });
  };

  const saveEdit = async () => {
    if (!editing || savingEdit || noteProblem(editing.text)) return;
    setSavingEdit(true);
    setEditError(null);
    const result = await runAction((csrf) =>
      updateCustomerNote(customerId, editing.id, editing.text, csrf),
    );
    setSavingEdit(false);
    if (!result.ok) {
      setEditError(result.fieldErrors?.body ?? result.error);
      toast({ tone: "danger", title: t.failed, description: result.error });
      return;
    }
    dispatch({ type: "updated", note: result.data });
    setEditing(null);
    toast({ tone: "success", title: t.updated });
  };

  const confirmRemove = async () => {
    if (!removing || removeBusy) return;
    setRemoveBusy(true);
    setRemoveError(null);
    const target = removing;
    const result = await runAction((csrf) => deleteCustomerNote(customerId, target.id, csrf));
    setRemoveBusy(false);
    if (!result.ok) {
      setRemoveError(result.error);
      toast({ tone: "danger", title: t.removeFailed, description: result.error });
      return;
    }
    dispatch({ type: "removed", id: target.id });
    setRemoving(null);
    toast({ tone: "success", title: t.removed });
  };

  const editProblem = editing ? noteProblem(editing.text) : null;

  return (
    <div className="flex flex-col gap-5 p-5">
      <p className="m-0 flex gap-2.5 text-body-sm leading-5 text-ink-muted">
        <Icon name="lock" size={18} className="mt-px shrink-0 text-gold-ink" />
        {t.lead}
      </p>

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void add();
        }}
        className="flex flex-col gap-3"
      >
        <Field
          label={t.addLabel}
          error={addError ?? undefined}
          aside={
            <span
              className="text-caption font-normal text-ink-muted tabular-nums"
              aria-live="polite"
            >
              {t.counter(draft.trim().length, NOTE_MAX)}
            </span>
          }
        >
          {(control) => (
            <TextArea
              {...control}
              value={draft}
              rows={3}
              placeholder={t.placeholder}
              onChange={(event) => setDraft(event.target.value)}
              disabled={adding}
            />
          )}
        </Field>
        <div className="flex justify-end">
          <Button type="submit" busy={adding} disabledReason={!adding && addBlocked}>
            <Icon name="plus" size={18} />
            {adding ? t.adding : t.add}
          </Button>
        </div>
      </form>

      <span aria-hidden="true" className="h-px bg-line" />

      {load.status === "loading" && (
        <p role="status" className="m-0 py-6 text-center text-body-sm text-ink-muted">
          {t.loading}
        </p>
      )}
      {load.status === "error" && (
        <div role="alert" className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="m-0 flex items-center gap-2 text-body-sm font-semibold text-ink">
            <Icon name="alert-circle" size={18} className="text-danger" />
            {t.loadFailed}
          </p>
          <p className="m-0 text-body-sm text-ink-muted">{load.message}</p>
          <Button
            variant="secondary"
            onClick={() => {
              setLoad({ status: "loading" });
              void runAction((csrf) => loadCustomerNotes(customerId, 1, csrf)).then((result) => {
                if (!result.ok) return setLoad({ status: "error", message: result.error });
                dispatch({ type: "replace", notes: result.data.items });
                setMeta({ page: result.data.page, pageCount: result.data.pageCount });
                setLoad({ status: "ready" });
              });
            }}
          >
            <Icon name="refresh" size={18} />
            {t.retry}
          </Button>
        </div>
      )}
      {load.status === "ready" &&
        (notes.length === 0 ? (
          <p className="m-0 py-6 text-center text-body-sm text-ink-muted">{t.empty}</p>
        ) : (
          <ol
            aria-label={t.timeline}
            aria-busy={paging || undefined}
            className="m-0 flex list-none flex-col gap-3 p-0"
          >
            {notes.map((note) => {
              const isEditing = editing?.id === note.id;
              const allowed = canEditNote(note);
              return (
                <li key={note.id} className="flex flex-col gap-2 rounded-md bg-surface px-4 py-3.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-body-sm font-bold text-ink">
                      {note.author ? t.by(note.author.name) : t.noAuthor}
                    </span>
                    <span className="text-caption font-normal text-ink-muted tabular-nums">
                      <time dateTime={note.createdAt} title={fmt.dateTimeShort(note.createdAt)}>
                        {fmt.ago(note.createdAt, now)}
                      </time>
                      {noteEdited(note) && <> · {t.edited}</>}
                    </span>
                  </div>
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <Field
                        label={t.editLabel}
                        error={editError ?? undefined}
                        aside={
                          <span className="text-caption font-normal text-ink-muted tabular-nums">
                            {t.counter(editing.text.trim().length, NOTE_MAX)}
                          </span>
                        }
                      >
                        {(control) => (
                          <TextArea
                            {...control}
                            value={editing.text}
                            rows={3}
                            disabled={savingEdit}
                            onChange={(event) =>
                              setEditing({ id: note.id, text: event.target.value })
                            }
                          />
                        )}
                      </Field>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          disabledReason={savingEdit && t.saving}
                          onClick={() => {
                            setEditing(null);
                            setEditError(null);
                          }}
                        >
                          {t.cancel}
                        </Button>
                        <Button
                          size="sm"
                          busy={savingEdit}
                          disabledReason={
                            !savingEdit && (editProblem ? t.saveBlocked : !editDirty && t.noChanges)
                          }
                          onClick={() => void saveEdit()}
                        >
                          <Icon name="check" size={16} />
                          {savingEdit ? t.saving : t.save}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="m-0 text-[14px] leading-5 break-words whitespace-pre-wrap text-ink">
                        {note.body}
                      </p>
                      <div className="flex flex-wrap justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabledReason={!allowed && t.notYours}
                          onClick={() => {
                            setEditError(null);
                            setEditing({ id: note.id, text: note.body });
                          }}
                        >
                          <Icon name="pencil" size={16} />
                          {t.edit}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabledReason={!allowed && t.notYours}
                          onClick={() => {
                            setRemoveError(null);
                            setRemoving(note);
                          }}
                        >
                          <Icon name="trash" size={16} />
                          {t.remove}
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        ))}

      {load.status === "ready" && meta.pageCount > 1 && (
        <nav
          aria-label={t.pagination}
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3"
        >
          <Button
            variant="outline"
            size="sm"
            onClick={() => void goTo(meta.page - 1)}
            disabledReason={meta.page <= 1 ? t.firstPage : paging ? t.loading : false}
          >
            <Icon name="chevron-left" size={16} />
            {t.previous}
          </Button>
          <span className="text-body-sm text-ink-muted tabular-nums">
            {t.page(meta.page, meta.pageCount)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void goTo(meta.page + 1)}
            disabledReason={meta.page >= meta.pageCount ? t.lastPage : paging ? t.loading : false}
          >
            {t.next}
            <Icon name="chevron-right" size={16} />
          </Button>
        </nav>
      )}

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => {
          if (!open && !removeBusy) setRemoving(null);
        }}
        title={t.removeTitle}
        description={t.removeLead}
      >
        {removeError && (
          <p
            role="alert"
            className="m-0 flex items-start gap-1.5 text-body-sm font-semibold text-ink"
          >
            <Icon name="alert-circle" size={16} className="mt-px shrink-0 text-danger" />
            {removeError}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button variant="outline" disabledReason={removeBusy && t.saving}>
              {t.removeCancel}
            </Button>
          </AlertDialogCancel>
          <Button variant="destructive" busy={removeBusy} onClick={() => void confirmRemove()}>
            {t.removeConfirm}
          </Button>
        </div>
      </AlertDialog>
    </div>
  );
}
