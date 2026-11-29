"use client";

import { useId, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { useFieldArray, useForm, type UseFormRegister } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import type { ChecklistTemplate } from "@/lib/operations";
import type { CatalogItem } from "@/lib/registry";
import {
  Label,
  Submit,
  heading,
  input,
  panel,
  title,
  useMutation,
} from "./shared";

const schema = z.object({
  name: z.string().trim().min(2, "Use pelo menos dois caracteres.").max(120),
  service_id: z.uuid("Selecione um serviço ativo."),
  items: z
    .array(
      z.object({
        description: z
          .string()
          .trim()
          .min(1, "Informe o que deve ser verificado.")
          .max(200),
        required: z.boolean(),
      }),
    )
    .min(1)
    .max(60),
});
type Fields = z.infer<typeof schema>;
const blank = { description: "", required: false };

function ItemEditor({
  id,
  index,
  count,
  error,
  register,
  move,
  remove,
}: {
  id: string;
  index: number;
  count: number;
  error?: string;
  register: UseFormRegister<Fields>;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
}) {
  const errorId = useId();
  const {
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    attributes,
    listeners,
  } = useSortable({ id });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className="grid min-w-0 gap-2 rounded-xl border bg-card p-3"
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-2">
        <Button
          type="button"
          variant="outline"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Arrastar item ${index + 1}`}
          aria-roledescription="item reordenável"
          className="size-11 touch-none px-0"
        >
          <GripVertical aria-hidden="true" />
        </Button>
        <Label label={`Descrição do item ${index + 1}`}>
          <input
            {...register(`items.${index}.description`)}
            className={input}
            required
            maxLength={200}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : undefined}
          />
        </Label>
      </div>
      {error && (
        <p id={errorId} className="text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 items-center gap-2 pr-2 text-sm">
          <input
            {...register(`items.${index}.required`)}
            type="checkbox"
            className="size-5 accent-primary"
          />{" "}
          Obrigatório
        </label>
        <Button
          type="button"
          variant="outline"
          aria-label={`Subir item ${index + 1}`}
          disabled={index === 0}
          onClick={() => move(index, index - 1)}
        >
          <ArrowUp size={16} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-label={`Descer item ${index + 1}`}
          disabled={index === count - 1}
          onClick={() => move(index, index + 1)}
        >
          <ArrowDown size={16} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="outline"
          aria-label={`Remover item ${index + 1}`}
          disabled={count === 1}
          onClick={() => remove(index)}
        >
          <Trash2 size={16} aria-hidden="true" />
        </Button>
      </div>
    </li>
  );
}

function TemplateForm({
  template,
  services,
  csrf,
  onSave,
  cancel,
}: {
  template: ChecklistTemplate | null;
  services: CatalogItem[];
  csrf: string;
  onSave: (template: ChecklistTemplate) => void;
  cancel: () => void;
}) {
  const formId = useId();
  const mutation = useMutation(csrf);
  const form = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: template?.name ?? "",
      service_id: template?.service_id ?? "",
      items: template?.items ?? [blank],
    },
  });
  const { fields, append, move, remove } = useFieldArray({
    name: "items",
    control: form.control,
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const errors = form.formState.errors;
  return (
    <form
      method="post"
      className={panel}
      onSubmit={form.handleSubmit((values) =>
        mutation.run<ChecklistTemplate>(
          template
            ? `/checklist-templates/${template.id}`
            : "/checklist-templates",
          template ? "PUT" : "POST",
          values,
          onSave,
        ),
      )}
    >
      <h2 className={heading}>{template ? "Editar modelo" : "Novo modelo"}</h2>
      <Label label="Nome do modelo">
        <input
          {...form.register("name")}
          autoFocus
          className={input}
          required
          minLength={2}
          maxLength={120}
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? `${formId}-name` : undefined}
        />
      </Label>
      {errors.name && (
        <p id={`${formId}-name`} className="text-sm text-red-800">
          {errors.name.message}
        </p>
      )}
      {template ? (
        <>
          <input type="hidden" {...form.register("service_id")} />
          <p>
            Serviço associado ·{" "}
            {
              services.find((service) => service.id === template.service_id)
                ?.name
            }
          </p>
        </>
      ) : (
        <>
          <Label label="Serviço associado">
            <select
              {...form.register("service_id")}
              required
              className={input}
              aria-invalid={!!errors.service_id}
              aria-describedby={
                errors.service_id ? `${formId}-service` : undefined
              }
            >
              <option value="">Selecione</option>
              {services
                .filter((service) => !service.archived_at)
                .map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
            </select>
          </Label>
          {errors.service_id && (
            <p id={`${formId}-service`} className="text-sm text-red-800">
              {errors.service_id.message}
            </p>
          )}
        </>
      )}
      <DndContext
        id={formId}
        sensors={sensors}
        collisionDetection={closestCenter}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Use espaço para selecionar, setas para mover e espaço para soltar. Escape cancela.",
          },
          announcements: {
            onDragStart: () => "Item selecionado.",
            onDragOver: ({ over }) =>
              over
                ? `Posição ${fields.findIndex((field) => field.id === over.id) + 1} de ${fields.length}.`
                : undefined,
            onDragEnd: ({ over }) =>
              over ? "Item movido." : "Ordem preservada.",
            onDragCancel: () => "Movimentação cancelada.",
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id)
            move(
              fields.findIndex((field) => field.id === active.id),
              fields.findIndex((field) => field.id === over.id),
            );
        }}
      >
        <SortableContext
          items={fields.map((field) => field.id)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="grid gap-2">
            {fields.map((field, index) => (
              <ItemEditor
                key={field.id}
                id={field.id}
                index={index}
                count={fields.length}
                error={errors.items?.[index]?.description?.message}
                register={form.register}
                move={move}
                remove={remove}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={mutation.busy || fields.length >= 60}
          onClick={() => append(blank)}
        >
          Adicionar item
        </Button>
        <Submit busy={mutation.busy}>Salvar modelo</Submit>
        <Button variant="outline" disabled={mutation.busy} onClick={cancel}>
          Cancelar edição
        </Button>
      </div>
      {mutation.feedback}
    </form>
  );
}

export function ChecklistTemplates({
  initial,
  services,
  csrf,
}: {
  initial: ChecklistTemplate[];
  services: CatalogItem[];
  csrf: string;
}) {
  const [templates, setTemplates] = useState(initial);
  const [editor, setEditor] = useState<ChecklistTemplate | null | undefined>();
  const [archived, setArchived] = useState(false);
  const [message, setMessage] = useState("");
  const mutation = useMutation(csrf);
  const rows = templates.filter((row) => !!row.archived_at === archived);
  function save(template: ChecklistTemplate) {
    setTemplates((old) => [
      ...old.filter((row) => row.id !== template.id),
      template,
    ]);
  }

  return (
    <div className="max-w-4xl">
      <h1 className={title}>Modelos de checklist</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          onClick={() => {
            setMessage("");
            setEditor(null);
          }}
          disabled={
            editor !== undefined ||
            !services.some((service) => !service.archived_at)
          }
        >
          Novo modelo de checklist
        </Button>
        <Button
          variant="outline"
          aria-pressed={archived}
          onClick={() => setArchived(!archived)}
        >
          {archived ? "Ver ativos" : "Ver arquivados"}
        </Button>
      </div>
      {editor !== undefined && (
        <TemplateForm
          key={editor?.id ?? "new"}
          template={editor}
          services={services}
          csrf={csrf}
          cancel={() => setEditor(undefined)}
          onSave={(template) => {
            save(template);
            setEditor(undefined);
            setMessage("Modelo salvo.");
          }}
        />
      )}
      {message && (
        <p className="mt-3 text-sm text-primary" role="status">
          {message}
        </p>
      )}
      {mutation.feedback}
      {!services.some((service) => !service.archived_at) && (
        <p className="mt-4">
          Cadastre um serviço ativo no catálogo para criar um modelo.
        </p>
      )}
      {!rows.length && (
        <p className="mt-4">
          {archived ? "Nenhum modelo arquivado." : "Nenhum modelo ativo."}
        </p>
      )}
      {rows.map((template) => (
        <article className={panel} key={template.id}>
          <h2 className={heading + " break-words"}>{template.name}</h2>
          <p className="break-words">
            {
              services.find((service) => service.id === template.service_id)
                ?.name
            }
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            {template.items.map((item, index) => (
              <li className="break-words" key={index}>
                {item.description} ·{" "}
                {item.required ? "Obrigatório" : "Opcional"}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={editor !== undefined}
              onClick={() => {
                setMessage("");
                setEditor(template);
              }}
            >
              Editar modelo
            </Button>
            <Button
              variant="outline"
              disabled={mutation.busy || editor !== undefined}
              onClick={() => {
                if (
                  !template.archived_at &&
                  !window.confirm("Arquivar este modelo de checklist?")
                )
                  return;
                setMessage("");
                void mutation.run<ChecklistTemplate>(
                  `/checklist-templates/${template.id}/status`,
                  "PUT",
                  { archived: !template.archived_at },
                  save,
                  template.archived_at
                    ? "Modelo reativado."
                    : "Modelo arquivado.",
                );
              }}
            >
              {template.archived_at ? "Reativar modelo" : "Arquivar modelo"}
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}
