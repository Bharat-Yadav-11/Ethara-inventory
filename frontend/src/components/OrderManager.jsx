import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Trash2,
  X,
  Eye,
  Loader2,
  Receipt,
  ShoppingCart,
  AlertTriangle,
} from "lucide-react";
import client, { extractErrorMessage } from "../api/client.js";
import { useToast } from "../context/ToastContext.jsx";
import Modal from "./ui/Modal.jsx";
import { formatCurrency, formatDateTime, toNumber } from "../utils/format.js";

let lineKey = 1;
const newLine = () => ({ key: lineKey++, product_id: "", quantity: "1" });

export default function OrderManager() {
  const toast = useToast();
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [customerId, setCustomerId] = useState("");
  const [lines, setLines] = useState([newLine()]);
  const [submitting, setSubmitting] = useState(false);

  const [detail, setDetail] = useState(null);

  const productMap = useMemo(
    () => Object.fromEntries(products.map((p) => [p.id, p])),
    [products]
  );
  const customerMap = useMemo(
    () => Object.fromEntries(customers.map((c) => [c.id, c])),
    [customers]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [o, p, c] = await Promise.all([
        client.get("/orders"),
        client.get("/products"),
        client.get("/customers"),
      ]);
      setOrders(o.data);
      setProducts(p.data);
      setCustomers(c.data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const updateLine = (key, field, value) =>
    setLines((ls) =>
      ls.map((l) => (l.key === key ? { ...l, [field]: value } : l))
    );
  const addLine = () => setLines((ls) => [...ls, newLine()]);
  const removeLine = (key) =>
    setLines((ls) => (ls.length === 1 ? ls : ls.filter((l) => l.key !== key)));

  const resetForm = () => {
    setCustomerId("");
    setLines([newLine()]);
  };

  const linePreview = (line) => {
    const product = productMap[Number(line.product_id)];
    const qty = parseInt(line.quantity, 10);
    if (!product || !Number.isInteger(qty) || qty <= 0) return null;
    return {
      product,
      qty,
      unitPrice: toNumber(product.price),
      subtotal: toNumber(product.price) * qty,
      overStock: qty > product.quantity,
    };
  };

  const previews = lines.map(linePreview);
  const total = previews.reduce((sum, p) => sum + (p ? p.subtotal : 0), 0);
  const hasOverStock = previews.some((p) => p && p.overStock);

  const validationError = () => {
    if (!customerId) return "Please select a customer.";
    const filled = lines.filter((l) => l.product_id !== "");
    if (filled.length === 0) return "Add at least one product line.";

    const seen = new Set();
    for (const l of filled) {
      const qty = parseInt(l.quantity, 10);
      if (!Number.isInteger(qty) || qty <= 0)
        return "Each line must have a quantity of at least 1.";
      if (seen.has(l.product_id))
        return "Each product can only appear once — combine quantities instead.";
      seen.add(l.product_id);
    }
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validationError();
    if (err) {
      toast.error(err);
      return;
    }

    const payload = {
      customer_id: Number(customerId),
      items: lines
        .filter((l) => l.product_id !== "")
        .map((l) => ({
          product_id: Number(l.product_id),
          quantity: parseInt(l.quantity, 10),
        })),
    };

    setSubmitting(true);
    try {
      const { data } = await client.post("/orders", payload);
      toast.success(
        `Order #${data.id} placed — total ${formatCurrency(data.total_amount)}.`
      );
      resetForm();
      await load();
    } catch (err) {
      // Surfaces the exact backend message, e.g. insufficient-stock detail.
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (order) => {
    if (
      !window.confirm(
        `Cancel order #${order.id}? Stock for its items will be restored.`
      )
    )
      return;
    try {
      await client.delete(`/orders/${order.id}`);
      toast.success(`Order #${order.id} cancelled; stock restored.`);
      await load();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <div>
      <header className="mb-7">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          Orders
        </h1>
        <p className="mt-1 text-sm text-zinc-400">
          Place new orders and review order history
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* ---------------- Order creation form ---------------- */}
        <section className="lg:col-span-2">
          <form onSubmit={handleSubmit} className="card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <ShoppingCart className="h-4 w-4 text-indigo-400" />
              New Order
            </h2>

            <div className="mt-4">
              <label className="label" htmlFor="customer">
                Customer
              </label>
              <select
                id="customer"
                className="input"
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
              >
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.email}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="label mb-0">Items</span>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1 text-sm font-medium text-indigo-400 transition-colors hover:text-indigo-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add item
                </button>
              </div>

              <div className="space-y-3">
                {lines.map((line, idx) => {
                  const preview = previews[idx];
                  return (
                    <div
                      key={line.key}
                      className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3"
                    >
                      <div className="flex gap-2">
                        <select
                          className="input"
                          value={line.product_id}
                          onChange={(e) =>
                            updateLine(line.key, "product_id", e.target.value)
                          }
                        >
                          <option value="">Product…</option>
                          {products.map((p) => (
                            <option
                              key={p.id}
                              value={p.id}
                              disabled={p.quantity === 0}
                            >
                              {p.name} ({formatCurrency(p.price)}) · stock{" "}
                              {p.quantity}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          className="input w-20"
                          value={line.quantity}
                          onChange={(e) =>
                            updateLine(line.key, "quantity", e.target.value)
                          }
                        />
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="btn-ghost px-2 disabled:opacity-30"
                          disabled={lines.length === 1}
                          aria-label="Remove line"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      {preview && (
                        <div className="mt-2 flex items-center justify-between text-xs">
                          <span className="text-zinc-500">
                            {preview.qty} × {formatCurrency(preview.unitPrice)}
                          </span>
                          {preview.overStock ? (
                            <span className="inline-flex items-center gap-1 font-medium text-red-400">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              Only {preview.product.quantity} in stock
                            </span>
                          ) : (
                            <span className="font-medium text-zinc-200">
                              {formatCurrency(preview.subtotal)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live total preview */}
            <div className="mt-4 flex items-center justify-between border-t border-zinc-800 pt-4">
              <span className="text-sm font-medium text-zinc-400">
                Estimated total
              </span>
              <span className="text-2xl font-semibold tracking-tight text-zinc-50">
                {formatCurrency(total)}
              </span>
            </div>
            {hasOverStock && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-red-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                One or more lines exceed available stock and will be rejected by
                the server.
              </p>
            )}

            <button
              type="submit"
              className="btn-primary mt-4 w-full"
              disabled={submitting}
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Placing order" : "Place Order"}
            </button>
          </form>
        </section>

        {/* ---------------- Order history ---------------- */}
        <section className="lg:col-span-3">
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-800">
                <thead>
                  <tr className="border-b border-zinc-800">
                    <th className="th">Order</th>
                    <th className="th">Customer</th>
                    <th className="th">Items</th>
                    <th className="th">Total</th>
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
                  ) : orders.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="flex flex-col items-center gap-3 py-12 text-center">
                          <Receipt className="h-8 w-8 text-zinc-600" />
                          <p className="text-sm text-zinc-400">
                            No orders yet. Place one using the form.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => {
                      const customer = customerMap[o.customer_id];
                      return (
                        <tr
                          key={o.id}
                          className="transition-colors hover:bg-zinc-800/50"
                        >
                          <td className="td">
                            <span className="font-medium text-zinc-100">
                              #{o.id}
                            </span>
                            <div className="text-xs text-zinc-500">
                              {formatDateTime(o.created_at)}
                            </div>
                          </td>
                          <td className="td">
                            {customer ? (
                              <>
                                <div className="font-medium text-zinc-200">
                                  {customer.name}
                                </div>
                                <div className="text-xs text-zinc-500">
                                  {customer.email}
                                </div>
                              </>
                            ) : (
                              <span className="text-zinc-500">
                                Customer #{o.customer_id}
                              </span>
                            )}
                          </td>
                          <td className="td">
                            <span className="badge bg-zinc-800 text-zinc-300 ring-zinc-700">
                              {o.items.length}
                            </span>
                          </td>
                          <td className="td font-semibold text-zinc-100">
                            {formatCurrency(o.total_amount)}
                          </td>
                          <td className="td">
                            <div className="flex justify-end gap-1">
                              <button
                                onClick={() => setDetail(o)}
                                className="btn-ghost px-2 py-1.5"
                                aria-label={`View order ${o.id}`}
                                title="View"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => handleCancel(o)}
                                className="btn-ghost px-2 py-1.5 text-zinc-400 hover:bg-red-950/40 hover:text-red-400"
                                aria-label={`Cancel order ${o.id}`}
                                title="Cancel order"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      {/* ---------------- Order detail modal ---------------- */}
      <Modal
        open={!!detail}
        title={detail ? `Order #${detail.id}` : ""}
        description={detail ? formatDateTime(detail.created_at) : ""}
        onClose={() => setDetail(null)}
        footer={
          <button className="btn-secondary" onClick={() => setDetail(null)}>
            Close
          </button>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                <p className="text-xs text-zinc-500">Customer</p>
                <p className="mt-0.5 text-sm font-medium text-zinc-100">
                  {customerMap[detail.customer_id]?.name ||
                    `#${detail.customer_id}`}
                </p>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                <p className="text-xs text-zinc-500">Total</p>
                <p className="mt-0.5 text-sm font-semibold text-zinc-100">
                  {formatCurrency(detail.total_amount)}
                </p>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-zinc-800">
              <table className="min-w-full divide-y divide-zinc-800">
                <thead>
                  <tr className="bg-zinc-950/40">
                    <th className="th">Product</th>
                    <th className="th">Qty</th>
                    <th className="th">Unit</th>
                    <th className="th text-right">Line total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70">
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td className="td text-zinc-200">
                        {productMap[item.product_id]?.name ||
                          `Product #${item.product_id}`}
                      </td>
                      <td className="td">{item.quantity}</td>
                      <td className="td">{formatCurrency(item.unit_price)}</td>
                      <td className="td text-right text-zinc-200">
                        {formatCurrency(item.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-zinc-800 bg-zinc-950/40">
                    <td className="td font-medium text-zinc-300" colSpan={3}>
                      Total
                    </td>
                    <td className="td text-right font-semibold text-zinc-50">
                      {formatCurrency(detail.total_amount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
