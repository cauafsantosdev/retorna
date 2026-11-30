"use client";

import type { ChecklistTemplate, Order } from "@/lib/operations";
import { dateTime } from "@/lib/registry";
import {
  Label,
  Submit,
  heading,
  input,
  panel,
  textarea,
  useMutation,
} from "./shared";

export function ChecklistSelect({
  templates,
  value,
  onChange,
  currentName,
  disabled,
}: {
  templates: ChecklistTemplate[];
  value: string;
  onChange: (value: string) => void;
  currentName?: string | null;
  disabled?: boolean;
}) {
  return (
    <Label label="Modelo de checklist">
      <select
        className={input}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Sem checklist</option>
        {value &&
          currentName &&
          !templates.some((template) => template.id === value) && (
            <option value={value}>{currentName} · modelo arquivado</option>
          )}
        {templates.map((template) => (
          <option key={template.id} value={template.id}>
            {template.name}
          </option>
        ))}
      </select>
    </Label>
  );
}

export function OrderChecklist({
  order,
  csrf,
  editable,
  templates,
  saved,
}: {
  order: Order;
  csrf: string;
  editable: boolean;
  templates?: ChecklistTemplate[];
  saved: (order: Order) => void;
}) {
  const mutation = useMutation(csrf);
  const items = order.checklist_items;
  const completed = items.filter((item) => item.completed_at).length;
  const pending = items.filter(
    (item) => item.required && !item.completed_at,
  ).length;
  const path = `/orders/${order.id}/checklist`;

  return (
    <section className={panel} aria-labelledby="checklist-heading">
      <h2 id="checklist-heading" tabIndex={-1} className={heading}>
        Checklist técnico
      </h2>
      {editable &&
        templates &&
        (order.checklist_locked ? (
          <p className="text-sm text-muted-foreground">
            O checklist já foi preenchido. O modelo aplicado está preservado
            nesta OS.
          </p>
        ) : (
          <ChecklistSelect
            templates={templates}
            value={order.checklist_template_id ?? ""}
            currentName={order.checklist_name}
            disabled={mutation.busy}
            onChange={(value) => {
              if (
                order.checklist_template_id &&
                !window.confirm(
                  "Trocar o checklist ainda não preenchido desta OS?",
                )
              )
                return;
              void mutation.run<Order>(
                path,
                "PUT",
                { checklist_template_id: value || null },
                saved,
                "Checklist atualizado.",
              );
            }}
          />
        ))}
      {items.length === 0 ? (
        <p>Nenhum checklist selecionado.</p>
      ) : (
        <>
          <div className="grid gap-2" aria-live="polite">
            <h3 className="break-words font-semibold">
              {order.checklist_name}
            </h3>
            <p>
              {completed} de {items.length} concluídos ·{" "}
              {pending === 1
                ? "1 item obrigatório pendente"
                : `${pending} itens obrigatórios pendentes`}
            </p>
            <progress
              className="h-2 w-full appearance-none overflow-hidden rounded-full bg-[#dbe8e4] [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-primary forced-colors:appearance-auto"
              max={items.length}
              value={completed}
              aria-label="Progresso do checklist"
            />
          </div>
          {mutation.feedback}
          <ol className="grid gap-3">
            {items.map((item) => (
              <li
                key={item.id}
                className="min-w-0 rounded-xl border p-3 sm:p-4"
              >
                <form
                  method="post"
                  className="grid gap-2"
                  aria-label={item.description}
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    void mutation.run<Order>(
                      `${path}/${item.id}`,
                      "PUT",
                      {
                        completed: data.has("completed"),
                        observation: data.get("observation"),
                      },
                      saved,
                      "Verificação salva.",
                    );
                  }}
                >
                  <p className="break-words font-semibold">
                    {item.position + 1}. {item.description}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {item.required ? "Obrigatório" : "Opcional"}
                  </p>
                  {editable ? (
                    <>
                      <label className="flex min-h-11 items-center gap-3">
                        <input
                          className="size-5 accent-primary"
                          type="checkbox"
                          name="completed"
                          defaultChecked={!!item.completed_at}
                          disabled={mutation.busy}
                        />
                        Verificação concluída
                      </label>
                      <Label label="Observação interna">
                        <textarea
                          name="observation"
                          defaultValue={item.observation}
                          maxLength={2000}
                          rows={2}
                          className={textarea}
                          disabled={mutation.busy}
                        />
                      </Label>
                      <Submit busy={mutation.busy}>Salvar verificação</Submit>
                    </>
                  ) : (
                    <>
                      <p>
                        {item.completed_at
                          ? "Verificação concluída"
                          : "Pendente"}
                      </p>
                      {item.observation && (
                        <p className="whitespace-pre-wrap break-words">
                          {item.observation}
                        </p>
                      )}
                    </>
                  )}
                  {item.completed_at && (
                    <p className="break-words text-sm text-muted-foreground">
                      Concluído por {item.completed_by_name} em{" "}
                      {dateTime.format(new Date(item.completed_at))}
                    </p>
                  )}
                </form>
              </li>
            ))}
          </ol>
        </>
      )}
      {items.length === 0 && mutation.feedback}
    </section>
  );
}
