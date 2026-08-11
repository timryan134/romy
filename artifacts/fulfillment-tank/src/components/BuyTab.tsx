import { useState, useEffect, useCallback } from "react";

type Store = { id: number; householdId: number; name: string; createdAt: string };
type ShoppingItem = {
  id: number; householdId: number; storeId: number | null;
  name: string; notes: string | null; quantity: string | null;
  inCart: boolean; createdAt: string; updatedAt: string;
};
type UndoEntry = { label: string; execute: () => Promise<void> };

export function BuyTab() {
  const BASE = import.meta.env.BASE_URL;
  const [stores, setStores] = useState<Store[]>([]);
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"cart" | "all">("cart");
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const [undoing, setUndoing] = useState(false);

  // Add store form
  const [showAddStore, setShowAddStore] = useState(false);
  const [newStoreName, setNewStoreName] = useState("");
  const [savingStore, setSavingStore] = useState(false);

  // Add item form
  const [showAddItem, setShowAddItem] = useState(false);
  const [newItemName, setNewItemName] = useState("");
  const [newItemStore, setNewItemStore] = useState<number | "">("");
  const [newItemQty, setNewItemQty] = useState("");
  const [savingItem, setSavingItem] = useState(false);

  // Inline item-to-store assignment
  const [assigningStore, setAssigningStore] = useState<number | null>(null);

  const pushUndo = useCallback((entry: UndoEntry) => {
    setUndoStack(s => [...s, entry]);
  }, []);

  const handleUndo = async () => {
    const last = undoStack[undoStack.length - 1];
    if (!last) return;
    setUndoing(true);
    try {
      await last.execute();
      setUndoStack(s => s.slice(0, -1));
    } finally {
      setUndoing(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([
      fetch(`${BASE}api/shopping/stores`, { credentials: "include" }).then(r => r.json()),
      fetch(`${BASE}api/shopping/items`, { credentials: "include" }).then(r => r.json()),
    ]).then(([sd, id]) => {
      setStores(sd.stores ?? []);
      setItems(id.items ?? []);
    }).finally(() => setLoading(false));
  }, [BASE]);

  async function addStore(e: React.FormEvent) {
    e.preventDefault();
    if (!newStoreName.trim()) return;
    setSavingStore(true);
    const name = newStoreName.trim();
    const res = await fetch(`${BASE}api/shopping/stores`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    });
    const data = await res.json();
    if (data.store) {
      setStores(s => [...s.filter(x => x.id !== data.store.id), data.store].sort((a, b) => a.name.localeCompare(b.name)));
      setNewStoreName("");
      setShowAddStore(false);
      const createdId = data.store.id;
      pushUndo({
        label: `Remove store "${name}"`,
        execute: async () => {
          await fetch(`${BASE}api/shopping/stores/${createdId}`, { method: "DELETE", credentials: "include" });
          setStores(s => s.filter(x => x.id !== createdId));
          setItems(items => items.map(it => it.storeId === createdId ? { ...it, storeId: null } : it));
        },
      });
    }
    setSavingStore(false);
  }

  async function deleteStore(id: number) {
    const store = stores.find(s => s.id === id);
    const affectedItems = items.filter(i => i.storeId === id);
    await fetch(`${BASE}api/shopping/stores/${id}`, { method: "DELETE", credentials: "include" });
    setStores(s => s.filter(x => x.id !== id));
    setItems(items => items.map(it => it.storeId === id ? { ...it, storeId: null } : it));
    if (store) {
      pushUndo({
        label: `Restore store "${store.name}"`,
        execute: async () => {
          const res = await fetch(`${BASE}api/shopping/stores`, {
            method: "POST", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: store.name }),
          });
          const data = await res.json();
          if (data.store) {
            setStores(s => [...s.filter(x => x.id !== data.store.id), data.store].sort((a, b) => a.name.localeCompare(b.name)));
            // Re-assign affected items to new store id
            for (const item of affectedItems) {
              const pr = await fetch(`${BASE}api/shopping/items/${item.id}`, {
                method: "PATCH", credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ storeId: data.store.id }),
              });
              const pd = await pr.json();
              if (pd.item) setItems(items => items.map(x => x.id === pd.item.id ? pd.item : x));
            }
          }
        },
      });
    }
  }

  async function addItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemName.trim()) return;
    setSavingItem(true);
    const res = await fetch(`${BASE}api/shopping/items`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newItemName.trim(),
        storeId: newItemStore || null,
        quantity: newItemQty.trim() || null,
        inCart: true,
      }),
    });
    const data = await res.json();
    if (data.item) {
      setItems(i => [...i, data.item].sort((a, b) => a.name.localeCompare(b.name)));
      const createdId = data.item.id;
      const name = data.item.name;
      setNewItemName("");
      setNewItemStore("");
      setNewItemQty("");
      setShowAddItem(false);
      pushUndo({
        label: `Remove "${name}"`,
        execute: async () => {
          await fetch(`${BASE}api/shopping/items/${createdId}`, { method: "DELETE", credentials: "include" });
          setItems(i => i.filter(x => x.id !== createdId));
        },
      });
    }
    setSavingItem(false);
  }

  async function toggleCart(item: ShoppingItem) {
    const wasInCart = item.inCart;
    const res = await fetch(`${BASE}api/shopping/items/${item.id}/cart`, {
      method: "POST", credentials: "include",
    });
    const data = await res.json();
    if (data.item) {
      setItems(items => items.map(x => x.id === data.item.id ? data.item : x));
      pushUndo({
        label: wasInCart ? `Add "${item.name}" back to cart` : `Remove "${item.name}" from cart`,
        execute: async () => {
          const r2 = await fetch(`${BASE}api/shopping/items/${item.id}/cart`, { method: "POST", credentials: "include" });
          const d2 = await r2.json();
          if (d2.item) setItems(items => items.map(x => x.id === d2.item.id ? d2.item : x));
        },
      });
    }
  }

  async function deleteItem(item: ShoppingItem) {
    await fetch(`${BASE}api/shopping/items/${item.id}`, { method: "DELETE", credentials: "include" });
    setItems(i => i.filter(x => x.id !== item.id));
    pushUndo({
      label: `Restore "${item.name}"`,
      execute: async () => {
        const res = await fetch(`${BASE}api/shopping/items`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: item.name,
            storeId: item.storeId,
            quantity: item.quantity,
            notes: item.notes,
            inCart: item.inCart,
          }),
        });
        const data = await res.json();
        if (data.item) setItems(i => [...i, data.item].sort((a, b) => a.name.localeCompare(b.name)));
      },
    });
  }

  async function assignItemStore(itemId: number, storeId: number | null) {
    const prevItem = items.find(i => i.id === itemId);
    const prevStoreId = prevItem?.storeId ?? null;
    const res = await fetch(`${BASE}api/shopping/items/${itemId}`, {
      method: "PATCH", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId }),
    });
    const data = await res.json();
    if (data.item) {
      setItems(items => items.map(x => x.id === data.item.id ? data.item : x));
      const newStore = stores.find(s => s.id === storeId);
      const oldStore = stores.find(s => s.id === prevStoreId);
      pushUndo({
        label: `Move "${prevItem?.name}" back to ${oldStore?.name ?? "no store"}`,
        execute: async () => {
          const r2 = await fetch(`${BASE}api/shopping/items/${itemId}`, {
            method: "PATCH", credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storeId: prevStoreId }),
          });
          const d2 = await r2.json();
          if (d2.item) setItems(items => items.map(x => x.id === d2.item.id ? d2.item : x));
        },
      });
    }
    setAssigningStore(null);
  }

  if (loading) return <div className="text-center py-20 text-sm text-gray-500">Loading…</div>;

  const cartItems = items.filter(i => i.inCart);
  const allItems = items;

  // Group cart items by store
  const storeGroups: { store: Store | null; items: ShoppingItem[] }[] = [];
  for (const store of stores) {
    const storeItems = cartItems.filter(i => i.storeId === store.id);
    if (storeItems.length > 0) storeGroups.push({ store, items: storeItems });
  }
  const unassigned = cartItems.filter(i => i.storeId == null);
  if (unassigned.length > 0) storeGroups.push({ store: null, items: unassigned });

  const inputCls = "w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors";
  const selectCls = "bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-500 transition-colors appearance-none [color-scheme:dark]";

  const lastUndo = undoStack[undoStack.length - 1];

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Shopping</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            {cartItems.length} item{cartItems.length !== 1 ? "s" : ""} to buy · {stores.length} store{stores.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {/* Undo button */}
          {lastUndo && (
            <button
              onClick={handleUndo}
              disabled={undoing}
              title={lastUndo.label}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/10 bg-white/4 hover:bg-white/8 text-gray-400 hover:text-white text-xs font-medium transition-all disabled:opacity-40 max-w-[160px]"
            >
              <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6" />
              </svg>
              <span className="truncate">{lastUndo.label}</span>
            </button>
          )}
          <button
            onClick={() => { setShowAddItem(true); setShowAddStore(false); }}
            className="px-4 py-2 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/20 text-violet-300 text-sm font-medium transition-all whitespace-nowrap"
          >
            + Add item
          </button>
        </div>
      </div>

      {/* View toggle */}
      <div className="flex items-center gap-1">
        {[{ id: "cart" as const, label: `Cart (${cartItems.length})` }, { id: "all" as const, label: `All items (${allItems.length})` }].map(v => (
          <button key={v.id} onClick={() => setView(v.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all ${view === v.id ? "bg-violet-600/30 text-violet-300 border border-violet-500/20" : "text-gray-500 hover:text-gray-200 hover:bg-white/5"}`}>
            {v.label}
          </button>
        ))}
      </div>

      {/* Add item form */}
      {showAddItem && (
        <form onSubmit={addItem} className="bg-white/3 border border-white/8 rounded-2xl p-4 space-y-3">
          <p className="text-sm font-semibold text-gray-200">New item</p>
          <input autoFocus value={newItemName} onChange={e => setNewItemName(e.target.value)}
            placeholder="Item name *" required className={inputCls} />
          <div className="grid grid-cols-2 gap-3">
            <select value={newItemStore} onChange={e => setNewItemStore(e.target.value ? Number(e.target.value) : "")}
              className={selectCls}>
              <option value="">No store</option>
              {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <input value={newItemQty} onChange={e => setNewItemQty(e.target.value)}
              placeholder="Qty (optional)" className={inputCls} />
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={savingItem || !newItemName.trim()}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">
              {savingItem ? "Adding…" : "Add to cart"}
            </button>
            <button type="button" onClick={() => setShowAddItem(false)}
              className="px-4 py-2 rounded-xl border border-white/10 text-gray-400 text-sm transition-all hover:border-white/20">
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Cart view — grouped by store */}
      {view === "cart" && (
        <div className="space-y-6">
          {cartItems.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-4xl mb-3">🛒</p>
              <p className="text-sm text-gray-500">Cart is empty</p>
              <p className="text-xs text-gray-600 mt-1">Text Romy an item to add it, or use the button above</p>
            </div>
          ) : storeGroups.map(({ store, items: storeItems }) => (
            storeItems.length === 0 ? null :
            <div key={store?.id ?? "none"}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-gray-200">{store?.name ?? "No store"}</p>
                  <span className="text-xs text-gray-600">({storeItems.length})</span>
                </div>
                {store && (
                  <button onClick={() => deleteStore(store.id)}
                    className="text-xs text-gray-700 hover:text-red-400 transition-all">Remove store</button>
                )}
              </div>
              <div className="space-y-1.5">
                {storeItems.map(item => (
                  <ItemRow
                    key={item.id} item={item} stores={stores}
                    onToggle={() => toggleCart(item)}
                    onDelete={() => deleteItem(item)}
                    onAssignStore={storeId => assignItemStore(item.id, storeId)}
                    assigningStore={assigningStore === item.id}
                    onStartAssign={() => setAssigningStore(item.id)}
                    onCancelAssign={() => setAssigningStore(null)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* All items view */}
      {view === "all" && (
        <div className="space-y-1.5">
          {allItems.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-8">No saved items yet.</p>
          ) : allItems.map(item => (
            <ItemRow
              key={item.id} item={item} stores={stores}
              onToggle={() => toggleCart(item)}
              onDelete={() => deleteItem(item)}
              onAssignStore={storeId => assignItemStore(item.id, storeId)}
              assigningStore={assigningStore === item.id}
              onStartAssign={() => setAssigningStore(item.id)}
              onCancelAssign={() => setAssigningStore(null)}
            />
          ))}
        </div>
      )}

      {/* Stores section */}
      <div className="pt-2 border-t border-white/8">
        <div className="flex items-center justify-between mb-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-widest">Stores</p>
          <button onClick={() => { setShowAddStore(v => !v); setShowAddItem(false); }}
            className="text-xs text-gray-500 hover:text-violet-300 transition-all">
            {showAddStore ? "Cancel" : "+ Add store"}
          </button>
        </div>
        {showAddStore && (
          <form onSubmit={addStore} className="flex gap-2 mb-3">
            <input autoFocus value={newStoreName} onChange={e => setNewStoreName(e.target.value)}
              placeholder="Store name" required
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:outline-none focus:border-violet-500 transition-colors" />
            <button type="submit" disabled={savingStore || !newStoreName.trim()}
              className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-all disabled:opacity-40">
              {savingStore ? "…" : "Add"}
            </button>
          </form>
        )}
        {stores.length === 0 ? (
          <p className="text-xs text-gray-600 italic">No stores yet — add one above or tell Romy "at HEB"</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {stores.map(s => (
              <div key={s.id} className="flex items-center gap-1.5 bg-white/4 border border-white/8 rounded-xl px-3 py-1.5">
                <span className="text-xs text-gray-300">{s.name}</span>
                <span className="text-xs text-gray-600 ml-1">({items.filter(i => i.storeId === s.id).length})</span>
                <button onClick={() => deleteStore(s.id)} className="text-gray-700 hover:text-red-400 transition-all text-xs ml-1">✕</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ItemRow({
  item, stores, onToggle, onDelete, onAssignStore, assigningStore, onStartAssign, onCancelAssign,
}: {
  item: ShoppingItem; stores: Store[];
  onToggle: () => void; onDelete: () => void;
  onAssignStore: (storeId: number | null) => void;
  assigningStore: boolean; onStartAssign: () => void; onCancelAssign: () => void;
}) {
  return (
    <div className={`flex items-center gap-3 bg-white/3 border border-white/8 rounded-xl px-4 py-3 group transition-colors hover:bg-white/5 ${item.inCart ? "" : "opacity-50"}`}>
      <button
        onClick={onToggle}
        className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-all ${
          item.inCart ? "border-white/20 hover:border-violet-400" : "bg-violet-600/40 border-violet-500/40"
        }`}
      >
        {!item.inCart && <span className="text-violet-300 text-xs">✓</span>}
      </button>
      <div className="flex-1 min-w-0">
        <p className={`text-sm ${item.inCart ? "text-gray-200" : "text-gray-400 line-through"}`}>{item.name}</p>
        {(item.quantity || assigningStore) && (
          <div className="flex items-center gap-2 mt-0.5">
            {item.quantity && <span className="text-xs text-gray-600">{item.quantity}</span>}
            {assigningStore && (
              <div className="flex items-center gap-1">
                <select
                  autoFocus
                  defaultValue={item.storeId ?? ""}
                  onChange={e => onAssignStore(e.target.value ? Number(e.target.value) : null)}
                  className="bg-[#13182a] border border-white/15 rounded-lg px-2 py-0.5 text-xs text-white focus:outline-none focus:border-violet-500 [color-scheme:dark]"
                >
                  <option value="">No store</option>
                  {stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                <button onClick={onCancelAssign} className="text-xs text-gray-600 hover:text-white">✕</button>
              </div>
            )}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all flex-shrink-0">
        {!assigningStore && (
          <button onClick={onStartAssign}
            className="text-xs text-gray-600 hover:text-violet-400 transition-all">
            store
          </button>
        )}
        <button onClick={onDelete}
          className="text-gray-700 hover:text-red-400 transition-all text-xs">✕</button>
      </div>
    </div>
  );
}
