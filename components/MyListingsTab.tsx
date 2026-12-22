"use client";

import { FormEvent, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { getErrorMessage } from "@/lib/errors";

type Props = {
  onError: (message: string) => void;
  onSuccess: (message: string) => void;
};

type ToolFields = {
  name: string;
  category: string;
  condition: string;
  description: string;
};

const EMPTY_FIELDS: ToolFields = {
  name: "",
  category: "",
  condition: "",
  description: "",
};

export function MyListingsTab({ onError, onSuccess }: Props) {
  const listings = useQuery(api.tools.myListings);
  const createTool = useMutation(api.tools.create);
  const updateTool = useMutation(api.tools.update);
  const removeTool = useMutation(api.tools.remove);

  const [newTool, setNewTool] = useState<ToolFields>(EMPTY_FIELDS);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<Id<"tools"> | null>(null);
  const [editFields, setEditFields] = useState<ToolFields>(EMPTY_FIELDS);
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<Id<"tools"> | null>(
    null,
  );
  const [deletingId, setDeletingId] = useState<Id<"tools"> | null>(null);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    onError("");
    try {
      await createTool(newTool);
      setNewTool(EMPTY_FIELDS);
      onSuccess("Tool listed successfully!");
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  }

  function startEdit(tool: {
    _id: Id<"tools">;
    name: string;
    category: string;
    condition: string;
    description: string;
  }) {
    setEditingId(tool._id);
    setEditFields({
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
    });
    setConfirmDeleteId(null);
  }

  async function handleUpdate(
    event: FormEvent<HTMLFormElement>,
    toolId: Id<"tools">,
  ) {
    event.preventDefault();
    setSaving(true);
    onError("");
    try {
      await updateTool({ toolId, ...editFields });
      setEditingId(null);
      onSuccess("Tool updated!");
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(toolId: Id<"tools">) {
    setDeletingId(toolId);
    onError("");
    try {
      await removeTool({ toolId });
      setConfirmDeleteId(null);
      onSuccess("Tool deleted.");
    } catch (err) {
      onError(getErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-lg font-semibold">Add a tool</h2>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          Share something you own with neighbors.
        </p>

        <form onSubmit={handleCreate} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Name
              <input
                type="text"
                required
                placeholder="Cordless drill"
                value={newTool.name}
                onChange={(event) =>
                  setNewTool((prev) => ({ ...prev, name: event.target.value }))
                }
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Category
              <input
                type="text"
                required
                placeholder="DIY"
                value={newTool.category}
                onChange={(event) =>
                  setNewTool((prev) => ({
                    ...prev,
                    category: event.target.value,
                  }))
                }
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Condition
              <input
                type="text"
                required
                placeholder="Good"
                value={newTool.condition}
                onChange={(event) =>
                  setNewTool((prev) => ({
                    ...prev,
                    condition: event.target.value,
                  }))
                }
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Description
            <textarea
              required
              rows={2}
              placeholder="Includes charger and drill bit set."
              value={newTool.description}
              onChange={(event) =>
                setNewTool((prev) => ({
                  ...prev,
                  description: event.target.value,
                }))
              }
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-normal text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>

          <button
            type="submit"
            disabled={creating}
            className="cursor-pointer rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
          >
            {creating ? "Adding..." : "Add tool"}
          </button>
        </form>
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">My listings</h2>

        {listings === undefined ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Loading your listings...
          </p>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
            You haven&apos;t listed any tools yet.
          </div>
        ) : (
          <ul className="space-y-4">
            {listings.map((tool) => {
              const isEditing = editingId === tool._id;
              const isConfirmingDelete = confirmDeleteId === tool._id;
              const isDeleting = deletingId === tool._id;

              return (
                <li
                  key={tool._id}
                  className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                >
                  {isEditing ? (
                    <form
                      onSubmit={(event) => handleUpdate(event, tool._id)}
                      className="space-y-4"
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Name
                          <input
                            type="text"
                            required
                            value={editFields.name}
                            onChange={(event) =>
                              setEditFields((prev) => ({
                                ...prev,
                                name: event.target.value,
                              }))
                            }
                            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Category
                          <input
                            type="text"
                            required
                            value={editFields.category}
                            onChange={(event) =>
                              setEditFields((prev) => ({
                                ...prev,
                                category: event.target.value,
                              }))
                            }
                            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </label>
                        <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                          Condition
                          <input
                            type="text"
                            required
                            value={editFields.condition}
                            onChange={(event) =>
                              setEditFields((prev) => ({
                                ...prev,
                                condition: event.target.value,
                              }))
                            }
                            className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                          />
                        </label>
                      </div>

                      <label className="flex flex-col gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                        Description
                        <textarea
                          required
                          rows={2}
                          value={editFields.description}
                          onChange={(event) =>
                            setEditFields((prev) => ({
                              ...prev,
                              description: event.target.value,
                            }))
                          }
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                        />
                      </label>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={saving}
                          className="cursor-pointer rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
                        >
                          {saving ? "Saving..." : "Save changes"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {tool.name}
                          </h3>
                          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            {tool.category}
                          </span>
                          <span className="text-xs text-zinc-500 dark:text-zinc-400">
                            Condition: {tool.condition}
                          </span>
                        </div>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400">
                          {tool.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => startEdit(tool)}
                          className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                        >
                          Edit
                        </button>

                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDelete(tool._id)}
                              className="cursor-pointer rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                              {isDeleting ? "Deleting..." : "Confirm delete"}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="cursor-pointer rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(tool._id)}
                            className="cursor-pointer rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-400 dark:hover:bg-rose-950/50"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
