import { useCallback, useEffect, useState } from "react";
import { Plus, Pencil, Trash2, Loader2, PackageSearch } from "lucide-react";
import client, { extractErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import Modal from "./ui/Modal.jsx";
import { formatCurrency } from "../utils/format.js";

const EMPTY_FORM = { name: "", sku: "", price: "", quantity: "" };

function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Name is required.";
  if (!form.sku.trim()) errors.sku = "SKU is required.";

  if (form.price === "" || form.price === null) {
    errors.price = "Price is required.";
  } else if (Number.isNaN(Number(form.price)) || Number(form.price) < 0) {
    errors.price = "Price must be a non-negative number.";
  }

  if (form.quantity === "" || form.quantity === null) {
    errors.quantity = "Quantity is required.";
  } else if (
    !Number.isInteger(Number(form.quantity)) ||
    Number(form.quantity) < 0
  ) {
    errors.quantity = "Quantity must be a non-negative whole number.";
  }
  return errors;
}

export default function ProductManager() {
  const toast = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get("/products");
      setProducts(data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (product) => {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      price: String(product.price),
      quantity: String(product.quantity),
    });
    setErrors({});
    setModalOpen(true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length > 0) return;

    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      price: Number(form.price),
      quantity: parseInt(form.quantity, 10),
    };

    setSaving(true);
    try {
      if (editing) {
        await client.put(`/products/${editing.id}`, payload);
        toast.success(`Product "${payload.name}" updated.`);
      } else {
        await client.post("/products", payload);
        toast.success(`Product "${payload.name}" created.`);
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (product) => {
    if (
      !window.confirm(
        `Delete "${product.name}" (SKU ${product.sku})? This cannot be undone.`
      )
    )
      return;
    try {
      await client.delete(`/products/${product.id}`);
      toast.success(`Product "${product.name}" deleted.`);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  const fieldError = (key) =>
    errors[key] ? (
      <p className="mt-1.5 text-xs text-red-400">{errors[key]}</p>
    ) : null;

  return (
    <div>
      <header className="mb-7 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
            Products
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage your product catalog
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Product
        </button>
      </header>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-800">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="th">Name</th>
                <th className="th">SKU</th>
                <th className="th">Price</th>
                <th className="th">Quantity</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {loading ? (
                <tr>
                  <td className="td" colSpan={5}>
                    <span className="inline-flex items-center gap-2 text-zinc-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading…
                    </span>
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    <div className="flex flex-col items-center gap-3 py-12 text-center">
                      <PackageSearch className="h-8 w-8 text-zinc-600" />
                      <p className="text-sm text-zinc-400">
                        No products yet. Create your first one.
                      </p>
                      <button onClick={openCreate} className="btn-secondary">
                        <Plus className="h-4 w-4" />
                        Add Product
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr
                    key={p.id}
                    className="transition-colors hover:bg-zinc-800/50"
                  >
                    <td className="td font-medium text-zinc-100">{p.name}</td>
                    <td className="td font-mono text-xs text-zinc-400">
                      {p.sku}
                    </td>
                    <td className="td">{formatCurrency(p.price)}</td>
                    <td className="td">
                      <span
                        className={
                          p.quantity < 10
                            ? "font-medium text-amber-400"
                            : "text-zinc-300"
                        }
                      >
                        {p.quantity}
                      </span>
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <button
                          onClick={() => openEdit(p)}
                          className="btn-ghost px-2 py-1.5"
                          aria-label={`Edit ${p.name}`}
                          title="Edit"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          className="btn-ghost px-2 py-1.5 text-zinc-400 hover:bg-red-950/40 hover:text-red-400"
                          aria-label={`Delete ${p.name}`}
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? "Edit Product" : "Add Product"}
        description={
          editing
            ? "Update the details for this product."
            : "Add a new product to your catalog."
        }
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="product-form"
              className="btn-primary"
              disabled={saving}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving" : editing ? "Save Changes" : "Create Product"}
            </button>
          </>
        }
      >
        <form id="product-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="name">
              Name
            </label>
            <input
              id="name"
              name="name"
              className="input"
              value={form.name}
              onChange={handleChange}
              placeholder="Wireless Mouse"
            />
            {fieldError("name")}
          </div>

          <div>
            <label className="label" htmlFor="sku">
              SKU
            </label>
            <input
              id="sku"
              name="sku"
              className="input font-mono"
              value={form.sku}
              onChange={handleChange}
              placeholder="WID-001"
            />
            {fieldError("sku")}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="label" htmlFor="price">
                Price (USD)
              </label>
              <input
                id="price"
                name="price"
                type="number"
                step="0.01"
                min="0"
                className="input"
                value={form.price}
                onChange={handleChange}
                placeholder="9.99"
              />
              {fieldError("price")}
            </div>
            <div>
              <label className="label" htmlFor="quantity">
                Quantity
              </label>
              <input
                id="quantity"
                name="quantity"
                type="number"
                step="1"
                min="0"
                className="input"
                value={form.quantity}
                onChange={handleChange}
                placeholder="100"
              />
              {fieldError("quantity")}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
