import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Loader2, UsersRound, Mail } from "lucide-react";
import client, { extractErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import Modal from "./ui/Modal.jsx";

const EMPTY_FORM = { name: "", email: "", phone: "" };

// Pragmatic client-side check; the backend (EmailStr) is authoritative.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(form) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Name is required.";
  if (!form.email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_RE.test(form.email.trim())) {
    errors.email = "Enter a valid email address.";
  }
  return errors;
}

export default function CustomerManager() {
  const toast = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get("/customers");
      setCustomers(data);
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
    setForm(EMPTY_FORM);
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
      email: form.email.trim(),
      phone: form.phone.trim() || null,
    };

    setSaving(true);
    try {
      await client.post("/customers", payload);
      toast.success(`Customer "${payload.name}" created.`);
      setModalOpen(false);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (customer) => {
    if (
      !window.confirm(
        `Delete "${customer.name}"? Their orders will also be removed.`
      )
    )
      return;
    try {
      await client.delete(`/customers/${customer.id}`);
      toast.success(`Customer "${customer.name}" deleted.`);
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
            Customers
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage your customer records
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Customer
        </button>
      </header>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-800">
            <thead>
              <tr className="border-b border-zinc-800">
                <th className="th">Name</th>
                <th className="th">Email</th>
                <th className="th">Phone</th>
                <th className="th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {loading ? (
                <tr>
                  <td className="td" colSpan={4}>
                    <span className="inline-flex items-center gap-2 text-zinc-400">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading…
                    </span>
                  </td>
                </tr>
              ) : customers.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    <div className="flex flex-col items-center gap-3 py-12 text-center">
                      <UsersRound className="h-8 w-8 text-zinc-600" />
                      <p className="text-sm text-zinc-400">
                        No customers yet. Add your first one.
                      </p>
                      <button onClick={openCreate} className="btn-secondary">
                        <Plus className="h-4 w-4" />
                        Add Customer
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                customers.map((c) => (
                  <tr
                    key={c.id}
                    className="transition-colors hover:bg-zinc-800/50"
                  >
                    <td className="td font-medium text-zinc-100">{c.name}</td>
                    <td className="td">
                      <span className="inline-flex items-center gap-1.5 text-zinc-300">
                        <Mail className="h-3.5 w-3.5 text-zinc-500" />
                        {c.email}
                      </span>
                    </td>
                    <td className="td text-zinc-400">{c.phone || "—"}</td>
                    <td className="td">
                      <div className="flex justify-end">
                        <button
                          onClick={() => handleDelete(c)}
                          className="btn-ghost px-2 py-1.5 text-zinc-400 hover:bg-red-950/40 hover:text-red-400"
                          aria-label={`Delete ${c.name}`}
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
        title="Add Customer"
        description="Create a new customer record."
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
              form="customer-form"
              className="btn-primary"
              disabled={saving}
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving ? "Saving" : "Create Customer"}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="c-name">
              Name
            </label>
            <input
              id="c-name"
              name="name"
              className="input"
              value={form.name}
              onChange={handleChange}
              placeholder="Ada Lovelace"
            />
            {fieldError("name")}
          </div>
          <div>
            <label className="label" htmlFor="c-email">
              Email
            </label>
            <input
              id="c-email"
              name="email"
              type="email"
              className="input"
              value={form.email}
              onChange={handleChange}
              placeholder="ada@example.com"
            />
            {fieldError("email")}
          </div>
          <div>
            <label className="label" htmlFor="c-phone">
              Phone <span className="font-normal text-zinc-600">(optional)</span>
            </label>
            <input
              id="c-phone"
              name="phone"
              className="input"
              value={form.phone}
              onChange={handleChange}
              placeholder="555-0100"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
