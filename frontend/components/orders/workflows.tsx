"use client";

import { useEffect, useRef, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, ArrowUp, ArrowDown, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Flow, Step } from "@/lib/operations";
import {
  Label,
  Submit,
  heading,
  input,
  panel,
  title,
  useMutation,
} from "./shared";

type Row = Step & { key: string };
let sequence = 0;
const rowKey = () => String(++sequence);
const blank = (): Row => ({
  key: rowKey(),
  name: "",
  color: "#08645a",
  public: false,
});

function SortableStep({
  row,
  index,
  count,
  change,
  move,
  remove,
}: {
  row: Row;
  index: number;
  count: number;
  change: (value: Partial<Step>) => void;
  move: (offset: number) => void;
  remove: () => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    attributes,
    listeners,
  } = useSortable({ id: row.key });
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition: transition,
      }}
      className="grid gap-3 rounded-xl border border-border bg-card p-3"
    >
      <div className="flex items-end gap-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          aria-roledescription="etapa reordenável"
          {...listeners}
          aria-label={`Arrastar etapa ${index + 1}`}
          className="grid size-11 shrink-0 touch-none place-items-center rounded-lg border border-input outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <GripVertical />
        </button>
        <Label label={`Etapa ${index + 1}`}>
          <input
            required
            maxLength={100}
            className={input}
            value={row.name}
            onChange={(e) => change({ name: e.target.value })}
          />
        </Label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          Cor
          <input
            type="color"
            value={row.color}
            onChange={(e) => change({ color: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={row.public}
            onChange={(e) => change({ public: e.target.checked })}
          />
          Visível ao cliente
        </label>
        <Button
          variant="outline"
          aria-label={`Subir etapa ${index + 1}`}
          disabled={!index}
          onClick={() => move(-1)}
        >
          <ArrowUp size={16} />
        </Button>
        <Button
          variant="outline"
          aria-label={`Descer etapa ${index + 1}`}
          disabled={index === count - 1}
          onClick={() => move(1)}
        >
          <ArrowDown size={16} />
        </Button>
        <Button
          variant="outline"
          aria-label={`Remover etapa ${index + 1}`}
          disabled={count === 1}
          onClick={remove}
        >
          <Trash2 size={16} />
        </Button>
      </div>
    </li>
  );
}

function FlowForm({
  flow,
  save,
  cancel,
  busy,
}: {
  flow: Flow | null;
  save: (body: object) => void;
  cancel: () => void;
  busy: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    flow ? flow.steps.map((s) => ({ ...s, key: rowKey() })) : [blank()],
  );
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    nameInput.current?.focus();
  }, []);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  function drag({ active, over }: DragEndEvent) {
    if (over && active.id !== over.id)
      setRows((old) =>
        arrayMove(
          old,
          old.findIndex((s) => s.key === active.id),
          old.findIndex((s) => s.key === over.id),
        ),
      );
  }
  return (
    <form
      method="post"
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        save({
          name: data.get("name"),
          description: data.get("description"),
          steps: rows.map(({ name, color, public: visible }) => ({
            name,
            color,
            public: visible,
          })),
        });
      }}
    >
      <h2 className={heading}>{flow ? "Editar fluxo" : "Novo fluxo"}</h2>
      <Label label="Nome do fluxo">
        <input
          ref={nameInput}
          className={input}
          name="name"
          required
          minLength={2}
          maxLength={120}
          defaultValue={flow?.name}
        />
      </Label>
      <Label label="Descrição">
        <input
          className={input}
          name="description"
          maxLength={2000}
          defaultValue={flow?.description}
        />
      </Label>
      <DndContext
        sensors={sensors}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "Pressione espaço para selecionar uma etapa. Use as setas para mudar de posição, espaço para soltar ou Escape para cancelar.",
          },
          announcements: {
            onDragStart: ({ active }) =>
              `Etapa ${rows.findIndex((r) => r.key === active.id) + 1} selecionada.`,
            onDragOver: ({ over }) =>
              over
                ? `Posição ${rows.findIndex((r) => r.key === over.id) + 1} de ${rows.length}.`
                : undefined,
            onDragEnd: ({ over }) =>
              over
                ? `Etapa solta na posição ${rows.findIndex((r) => r.key === over.id) + 1}.`
                : "Ordem preservada.",
            onDragCancel: () => "Movimentação cancelada.",
          },
        }}
        collisionDetection={closestCenter}
        onDragEnd={drag}
      >
        <SortableContext
          items={rows.map((r) => r.key)}
          strategy={verticalListSortingStrategy}
        >
          <ol className="grid gap-2">
            {rows.map((row, i) => (
              <SortableStep
                key={row.key}
                row={row}
                index={i}
                count={rows.length}
                change={(value) =>
                  setRows((old) =>
                    old.map((r) =>
                      r.key === row.key ? { ...r, ...value } : r,
                    ),
                  )
                }
                move={(offset) =>
                  setRows((old) => arrayMove(old, i, i + offset))
                }
                remove={() =>
                  setRows((old) => old.filter((r) => r.key !== row.key))
                }
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={rows.length >= 60}
          onClick={() => setRows([...rows, blank()])}
        >
          Adicionar etapa
        </Button>
        <Submit busy={busy}>Salvar fluxo</Submit>
        <Button variant="outline" onClick={cancel}>
          Cancelar edição
        </Button>
      </div>
    </form>
  );
}

export function Workflows({
  initial,
  csrf,
}: {
  initial: Flow[];
  csrf: string;
}) {
  const [flows, setFlows] = useState(initial);
  const [editing, setEditing] = useState<Flow | null | undefined>(undefined);
  const [archived, setArchived] = useState(false);
  const editorTrigger = useRef<HTMLButtonElement>(null);
  const mutation = useMutation(csrf);
  const filtered = flows.filter((f) => Boolean(f.archived_at) === archived);
  function openEditor(flow: Flow | null, trigger: HTMLButtonElement) {
    editorTrigger.current = trigger;
    setEditing(flow);
  }
  function closeEditor() {
    setEditing(undefined);
    editorTrigger.current?.focus();
  }
  function update(flow: Flow) {
    setFlows((old) =>
      old.some((f) => f.id === flow.id)
        ? old.map((f) => (f.id === flow.id ? flow : f))
        : [...old, flow],
    );
    if (editing !== undefined) closeEditor();
  }
  return (
    <div className="max-w-4xl">
      <h1 className={title}>Modelos de fluxo</h1>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button onClick={(event) => openEditor(null, event.currentTarget)}>
          Criar fluxo
        </Button>
        <label className="flex gap-2">
          <input
            type="checkbox"
            checked={archived}
            onChange={(e) => setArchived(e.target.checked)}
          />
          Mostrar arquivados
        </label>
      </div>
      {editing !== undefined && (
        <FlowForm
          key={editing?.id ?? "new"}
          flow={editing}
          busy={mutation.busy}
          cancel={closeEditor}
          save={(body) =>
            void mutation.run<Flow>(
              editing ? `/workflows/${editing.id}` : "/workflows",
              editing ? "PUT" : "POST",
              body,
              update,
            )
          }
        />
      )}
      {mutation.feedback}
      {!filtered.length && (
        <p className={panel}>Nenhum fluxo nesta situação.</p>
      )}
      {filtered.map((flow) => (
        <section key={flow.id} className={panel}>
          <h2 className={heading}>{flow.name}</h2>
          {flow.description && <p>{flow.description}</p>}
          <ol className="flex flex-wrap gap-2">
            {flow.steps.map((s, i) => (
              <li
                key={i}
                className="rounded border-l-4 bg-muted px-2 py-1 text-sm"
                style={{ borderColor: s.color }}
              >
                {i + 1}. {s.name} · {s.public ? "Pública" : "Interna"}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={(event) => openEditor(flow, event.currentTarget)}
            >
              Editar {flow.name}
            </Button>
            <Button
              variant="outline"
              disabled={mutation.busy}
              onClick={() => {
                if (
                  flow.archived_at ||
                  window.confirm("Arquivar este modelo de fluxo?")
                )
                  void mutation.run<Flow>(
                    `/workflows/${flow.id}/status`,
                    "PUT",
                    { archived: !flow.archived_at },
                    update,
                  );
              }}
            >
              {flow.archived_at ? "Reativar" : "Arquivar"}
            </Button>
          </div>
        </section>
      ))}
    </div>
  );
}
